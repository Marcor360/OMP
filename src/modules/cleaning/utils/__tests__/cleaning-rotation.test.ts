import {
  buildCleaningRotation,
  countCleaningTurns,
  findPreviousCleaningSchedule,
  isCleaningRowVacant,
  type CleaningPlanningRow,
} from '@/src/modules/cleaning/utils/cleaning-rotation';

const groups = [
  { id: 'z', name: 'Grupo 1' },
  { id: 'y', name: 'Grupo 2' },
  { id: 'x', name: 'Grupo 10' },
];
const knownGroupIds = new Set(['x', 'y', 'z']);

const row = (
  meetingDate: string,
  overrides: Partial<CleaningPlanningRow> = {}
): CleaningPlanningRow => ({
  meetingId: `${meetingDate}-${overrides.meetingType ?? 'weekend'}`,
  meetingTitle: 'Reunión',
  meetingDate,
  meetingType: 'weekend',
  ...overrides,
});

const rotate = (
  rows: CleaningPlanningRow[],
  overrides: Partial<Parameters<typeof buildCleaningRotation>[0]> = {}
) =>
  buildCleaningRotation({
    rows,
    groups,
    knownGroupIds,
    previousItems: [],
    mode: 'fill',
    today: '2027-01-01',
    ...overrides,
  }).map((item) => item.cleaningGroupId);

describe('buildCleaningRotation', () => {
  it('follows the natural order of the group names and starts over', () => {
    const rows = ['02', '09', '16', '23'].map((day) => row(`2027-01-${day}`));
    expect(rotate(rows)).toEqual(['z', 'y', 'x', 'z']);
  });

  it('assigns by date even when the rows arrive unsorted', () => {
    expect(rotate([row('2027-01-16'), row('2027-01-02'), row('2027-01-09')])).toEqual(['x', 'z', 'y']);
  });

  it('continues after the last group of the previous schedule', () => {
    const previousItems = [
      { meetingDate: '2026-12-26', meetingType: 'weekend' as const, cleaningGroupId: 'z', status: 'scheduled' as const },
      { meetingDate: '2026-12-19', meetingType: 'weekend' as const, cleaningGroupId: 'x', status: 'completed' as const },
      { meetingDate: '2026-12-29', meetingType: 'midweek' as const, cleaningGroupId: 'y', status: 'cancelled' as const },
      { meetingDate: '2027-01-09', meetingType: 'weekend' as const, cleaningGroupId: 'y', status: 'scheduled' as const },
    ];
    expect(rotate([row('2027-01-02'), row('2027-01-09'), row('2027-01-16')], { previousItems }))
      .toEqual(['y', 'x', 'z']);
  });

  it('keeps manual choices and does not repeat the group on the meeting before them', () => {
    const rows = [
      row('2027-01-02'),
      row('2027-01-09', { cleaningGroupId: 'y' }),
      row('2027-01-16'),
      row('2027-01-23'),
    ];
    expect(rotate(rows)).toEqual(['z', 'y', 'x', 'z']);
    rows[1].cleaningGroupId = 'z';
    expect(rotate(rows)).toEqual(['y', 'z', 'x', 'y']);
  });

  it('skips meetings reserved for several groups', () => {
    const rows = [row('2027-01-02'), row('2027-01-09', { reservedForCleaning: true }), row('2027-01-16')];
    expect(rotate(rows)).toEqual(['z', undefined, 'y']);
  });

  it('replaces upcoming choices but never past ones', () => {
    const rows = ['2026-12-26', '2027-01-02', '2027-01-09'].map((date) => row(date, { cleaningGroupId: 'z' }));
    expect(rotate(rows, { mode: 'replace' })).toEqual(['z', 'y', 'x']);
  });

  it('gives the same group to meetings that share date and type', () => {
    const rows = [row('2027-01-02'), row('2027-01-02', { meetingId: 'other' }), row('2027-01-09')];
    expect(rotate(rows)).toEqual(['z', 'z', 'y']);
  });

  it('treats a deleted group as vacant and supports one or no groups', () => {
    const rows = [row('2027-01-02', { cleaningGroupId: 'deleted' }), row('2027-01-09')];
    expect(isCleaningRowVacant(rows[0], knownGroupIds)).toBe(true);
    expect(rotate(rows)).toEqual(['z', 'y']);
    expect(rotate(rows, { groups: [groups[0]] })).toEqual(['z', 'z']);
    expect(rotate(rows, { groups: [] })).toEqual(['deleted', undefined]);
  });
});

describe('countCleaningTurns', () => {
  it('lists every group in rotation order, including those without turns', () => {
    const rows = [row('2027-01-02', { cleaningGroupId: 'z' }), row('2027-01-09', { cleaningGroupId: 'z' })];
    expect(countCleaningTurns(rows, groups)).toEqual([
      { id: 'z', name: 'Grupo 1', turns: 2 },
      { id: 'y', name: 'Grupo 2', turns: 0 },
      { id: 'x', name: 'Grupo 10', turns: 0 },
    ]);
  });
});

describe('findPreviousCleaningSchedule', () => {
  it('returns the latest published schedule that began before the range', () => {
    const schedules = [
      { id: 'old', status: 'published' as const, startDate: '2026-10-01', endDate: '2026-10-31' },
      { id: 'previous', status: 'published' as const, startDate: '2026-11-01', endDate: '2026-12-31' },
      { id: 'draft', status: 'draft' as const, startDate: '2026-12-01', endDate: '2026-12-31' },
      { id: 'next', status: 'published' as const, startDate: '2027-02-01', endDate: '2027-02-28' },
    ];
    expect(findPreviousCleaningSchedule(schedules, '2027-01-01')?.id).toBe('previous');
    expect(findPreviousCleaningSchedule(schedules, '2027-01-01', 'previous')?.id).toBe('old');
    expect(findPreviousCleaningSchedule([], '2027-01-01')).toBeUndefined();
  });
});
