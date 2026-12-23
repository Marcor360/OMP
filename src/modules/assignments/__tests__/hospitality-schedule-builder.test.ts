import { createParticipationTally } from '@/src/modules/assignments/utils/planning-fairness';
import { restoreSelections, selectionEdits } from '../utils/hospitality-local-draft';
import type { ParticipationRole } from "@/functions/src/shared/participation";
import {
  DEFAULT_OPTIONAL_ROLES,
  fillHospitalityVacancies,
  buildItemsFromRows,
  buildRowsFromMeetings,
  publishedAssignmentAction,
  rolesForMeetingType,
  selectInitialHospitalitySchedule,
} from '@/src/modules/assignments/hooks/useHospitalityScheduleBuilder';
import { explainAutomaticChoices } from '../utils/choice-explanations';
import { canArchiveHospitalitySchedule } from '@/src/modules/assignments/components/HospitalityScheduleSetup';
import type { HospitalitySchedule, HospitalityScheduleItem } from '@/src/types/hospitality-microphones';
import type { Meeting } from '@/src/types/meeting';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));
jest.mock('@/src/context/user-context', () => ({ useUser: jest.fn() }));
jest.mock('@/src/i18n', () => ({ useI18n: jest.fn() }));
jest.mock('@/src/services/hospitality-microphones/hospitality-microphones-service', () => ({}));
jest.mock('@/src/services/meetings/meetings-service', () => ({}));
jest.mock('@/src/services/hospitality-microphones/planning-availability', () => ({}));
jest.mock('@/src/services/users/active-users-service', () => ({}));

const makeSchedule = (
  id: string,
  status: HospitalitySchedule['status'],
  createdAtMillis: number
): HospitalitySchedule => ({
  id,
  congregationId: 'cong-1',
  title: id,
  startDate: '2026-08-01',
  endDate: '2026-09-30',
  monthIds: ['2026-08', '2026-09'],
  totalMeetings: 1,
  status,
  createdBy: 'uid-1',
  updatedBy: 'uid-1',
  createdAt: { toMillis: () => createdAtMillis } as never,
  updatedAt: { toMillis: () => createdAtMillis } as never,
  draftRevision: 0,
});

describe('hospitality schedule builder helpers', () => {
  it('prefers the published current schedule, otherwise the newest draft', () => {
    const olderDraft = makeSchedule('draft-old', 'draft', 1);
    const newerDraft = makeSchedule('draft-new', 'draft', 2);
    const published = makeSchedule('published', 'published', 1);

    expect(selectInitialHospitalitySchedule([olderDraft, newerDraft], '2026-08-11')?.id)
      .toBe('draft-new');
    expect(selectInitialHospitalitySchedule([newerDraft, published], '2026-08-11')?.id)
      .toBe('published');
  });

  it('keeps assignments separate for two meetings of the same type and date', () => {
    const meetings = [
      { id: 'meeting-1', title: 'First', type: 'weekend', meetingCategory: 'weekend', meetingDate: '2026-08-15' },
      { id: 'meeting-2', title: 'Second', type: 'weekend', meetingCategory: 'weekend', meetingDate: '2026-08-15' },
    ] as unknown as Meeting[];
    const items = [
      { id: 'firestore-item-a', meetingId: 'meeting-1', meetingDate: '2026-08-15', meetingType: 'weekend', roleKey: 'microphoneOne', userId: 'user-1', status: 'scheduled' },
      { id: 'firestore-item-b', meetingId: 'meeting-2', meetingDate: '2026-08-15', meetingType: 'weekend', roleKey: 'microphoneOne', userId: 'user-2', status: 'scheduled' },
    ] as HospitalityScheduleItem[];

    const rows = buildRowsFromMeetings(meetings, items, DEFAULT_OPTIONAL_ROLES);

    expect(rows[0].assignments.microphoneOne).toBe('user-1');
    expect(rows[1].assignments.microphoneOne).toBe('user-2');
    expect(rows[0].assignmentItemIds.microphoneOne).toBe('firestore-item-a');
    expect(rows[1].assignmentItemIds.microphoneOne).toBe('firestore-item-b');
  });

  it('includes meeting ids and leaves user validation to the callable', () => {
    const items = buildItemsFromRows({
      rows: [{
        meetingId: 'meeting-1',
        meetingTitle: 'Meeting',
        meetingDate: '2026-08-12',
        meetingType: 'midweek',
        assignments: { microphoneOne: 'inactive-user' },
        assignmentItemIds: {},
      }],
      optionalRoles: DEFAULT_OPTIONAL_ROLES,
    });

    expect(items).toEqual([{
      meetingId: 'meeting-1',
      meetingDate: '2026-08-12',
      meetingType: 'midweek',
      roleKey: 'microphoneOne',
      userId: 'inactive-user',
    }]);
  });

  it('keeps a missing published cell on the assign flow and a persisted cell on substitute', () => {
    const base = {
      meetingId: 'meeting-1', meetingTitle: 'Meeting', meetingDate: '2026-10-12',
      meetingType: 'midweek' as const, assignments: {}, assignmentItemIds: {},
    };
    expect(publishedAssignmentAction(base, 'microphoneOne')).toBe('assign');
    expect(publishedAssignmentAction({ ...base, assignmentItemIds: { microphoneOne: 'real-doc-id' } }, 'microphoneOne'))
      .toBe('substitute');
  });

  it('lets editors archive drafts but reserves published schedules for managers', () => {
    expect(canArchiveHospitalitySchedule('draft', true, false)).toBe(true);
    expect(canArchiveHospitalitySchedule('published', true, false)).toBe(false);
    expect(canArchiveHospitalitySchedule('published', true, true)).toBe(true);
    expect(canArchiveHospitalitySchedule('archived', true, true)).toBe(false);
  });
});

it('fills authorized vacancies without changing manual choices or reusing one-time volunteers', () => {
  const meetings = ['2026-12-06', '2026-12-13', '2027-01-03'].map((meetingDate, index) => ({
    id: 'm' + index, title: 'Meeting', type: 'weekend', meetingDate, chairmanUserId: 'chair',
  })) as unknown as Meeting[];
  const rows = buildRowsFromMeetings(meetings);
  rows[0].assignments.microphoneOne = 'manual';
  rows[0].program!.readers.add('reader');
  rows[0].program!.opening.add('opening');
  const volunteer = (uid: string, roles: ParticipationRole[], once = false) => ({
    uid, displayName: uid, congregationId: 'c', isActive: true, isElder: true, isMinisterialServant: false,
    participation: { roles, monthlyLimit: 1, once },
  });
  const users = [
    volunteer('manual', ['microphone']), volunteer('reader', ['microphone']),
    volunteer('opening', ['attendant', 'microphone']), volunteer('once', ['attendant'], true),
    volunteer('away', ['attendant']), volunteer('chair', ['chairman', 'attendant']),
  ];
  const away = { '2026-12-06': new Set(['away']) };
  const filled = fillHospitalityVacancies(rows, users, DEFAULT_OPTIONAL_ROLES, away);
  expect(filled[0].assignments).toMatchObject({
    chairman: 'chair', microphoneOne: 'manual', microphoneTwo: 'opening', attendantDoor: 'once',
  });
  expect(filled[1].assignments.microphoneOne).toBe('reader');
  expect(filled.flatMap(row => Object.values(row.assignments)).filter(id => id === 'once')).toHaveLength(1);
  expect(fillHospitalityVacancies(filled, users, DEFAULT_OPTIONAL_ROLES, away)).toEqual(filled);
  expect(rows[0].assignments.microphoneTwo).toBeUndefined();
});

it('reserves the only authorized reader before filling a microphone vacancy', () => {
  const rows = buildRowsFromMeetings([{ id: 'meeting', type: 'weekend', meetingDate: '2027-01-03' }] as unknown as Meeting[]);
  const user = (uid: string, roles: ParticipationRole[]) => ({
    uid, displayName: uid, congregationId: 'c', isActive: true, isElder: true, isMinisterialServant: false,
    participation: { roles, monthlyLimit: 2 },
  });
  const users = [user('a', ['microphone', 'watchtowerReader']), user('b', ['microphone'])];
  const [row] = fillHospitalityVacancies(rows, users, DEFAULT_OPTIONAL_ROLES, {});
  expect(row.assignments.watchtowerReader).toBe('a');
  expect(row.assignments.microphoneOne).toBe('b');
});

it('restores local changes and clears while preserving a conflicting remote assignment', () => {
  const base = buildRowsFromMeetings([{ id: 'm', type: 'weekend', meetingDate: '2027-01-03' }] as unknown as Meeting[]);
  base[0].assignments.microphoneTwo = 'original';
  const edited = [{ ...base[0], assignments: { ...base[0].assignments, microphoneOne: 'local', microphoneTwo: undefined, chairman: 'local-chair' } }];
  const edits = selectionEdits(base, edited);
  const current = [{ ...base[0], assignments: { ...base[0].assignments, chairman: 'remote-chair', audioVideo: 'remote-av' } }];
  const restored = restoreSelections(current, edits);
  expect(restored.conflicts).toBe(1);
  expect(restored.rows[0].assignments).toMatchObject({ chairman: 'remote-chair', audioVideo: 'remote-av', microphoneOne: 'local', microphoneTwo: undefined });
  expect(current[0].assignments.microphoneTwo).toBe('original');
});

it('keeps the calendar day of a meeting whose date arrives as text', () => {
  const [row] = buildRowsFromMeetings([{ id: 'm', type: 'weekend', meetingDate: '2026-12-06' }] as unknown as Meeting[]);
  expect(row.meetingDate).toBe('2026-12-06');
});

it('never fills a vacancy with someone who is unavailable that day', () => {
  const rows = buildRowsFromMeetings(['2027-01-03', '2027-01-10'].map((meetingDate) => (
    { id: meetingDate, type: 'weekend', meetingDate })) as unknown as Meeting[]);
  rows[0].unavailable = new Set(['traveler']);
  const users = [{
    uid: 'traveler', displayName: 'traveler', congregationId: 'c', isActive: true, isElder: true, isMinisterialServant: false,
    participation: { roles: ['audioVideo'] as ParticipationRole[], monthlyLimit: 4 },
  }];
  const filled = fillHospitalityVacancies(rows, users, DEFAULT_OPTIONAL_ROLES, {});
  expect(filled.map((row) => row.assignments.audioVideo)).toEqual([undefined, 'traveler']);
});

it('explains every fair choice of the engine without contradicting it', () => {
  const rows = buildRowsFromMeetings(['2027-01-03', '2027-01-10', '2027-01-17', '2027-02-07'].map((meetingDate) => (
    { id: meetingDate, type: 'weekend', meetingDate })) as unknown as Meeting[]);
  rows[1].assignments.microphoneOne = 'p3';
  const users = Array.from({ length: 12 }, (_, index) => ({
    uid: `p${index}`, displayName: `p${index}`, congregationId: 'c', isActive: true, isElder: true, isMinisterialServant: false,
    participation: {
      roles: ['chairman', 'microphone', 'attendant', 'audioVideo', 'watchtowerReader'] as ParticipationRole[], monthlyLimit: 8,
    },
  }));
  const history = [{ uid: 'p0', date: '2026-12-27' }, { uid: 'p1', date: '2026-12-20' }];
  const filled = fillHospitalityVacancies(rows, users, DEFAULT_OPTIONAL_ROLES, {}, history).map((row, index) => ({
    ...row,
    automatic: Object.fromEntries(Object.keys(row.assignments)
      .filter((role) => !rows[index].assignments[role as keyof typeof row.assignments]).map((role) => [role, true])),
  }));
  const reasons = [...explainAutomaticChoices({
    rows: filled, users, history, outgoing: {}, roleKeysFor: (row) => rolesForMeetingType(row.meetingType),
  }).values()].map((choice) => choice.reason);
  expect(reasons).toHaveLength(27);
  expect(reasons).not.toContain('balance');
  expect(reasons).not.toContain('outdated');
});

it('does not spend the schedule limit on outgoing talks', () => {
  const tally = createParticipationTally([
    { uid: 'a', date: '2027-01-02', talk: true }, { uid: 'a', date: '2026-12-20' }, { uid: 'b', date: '2027-01-02' },
  ]);
  expect([tally.count('a', '2027-01'), tally.count('b', '2027-01')]).toEqual([0, 1]);
  expect(tally.lastDate('a')).toBe('2027-01-02');
});
