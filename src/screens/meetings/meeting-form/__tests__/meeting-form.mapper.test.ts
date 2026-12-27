jest.mock('firebase/firestore', () => {
  class MockTimestamp {
    private readonly mockDate: Date;

    constructor(mockDate: Date) {
      this.mockDate = mockDate;
    }

    static fromDate(mockDate: Date) {
      return new MockTimestamp(mockDate);
    }

    toDate() {
      return this.mockDate;
    }
  }

  return { Timestamp: MockTimestamp };
});

jest.mock('@/src/modules/assignments/utils/meeting-readers', () => ({
  isHospitalityMicrophonesControlledReader: () => false,
}));

import { Timestamp } from 'firebase/firestore';

import {
  MIDWEEK_MEETING_DAY_OPTIONS,
  WEEKEND_MEETING_DAY_OPTIONS,
  buildMeetingDayChoices,
  buildMeetingPayload,
  toMidweekDetails,
  formatDateInput,
  inferMidweekMeetingDay,
  resolveOpenMeetingDay,
  inferWeekendMeetingDay,
  normalizeText,
  normalizeUrl,
} from '../meeting-form.mapper';

describe('meeting-form.mapper', () => {
  it('keeps text and URL normalization behavior', () => {
    expect(normalizeText('  Reunion  ')).toBe('Reunion');
    expect(normalizeText('   ')).toBeUndefined();
    expect(normalizeUrl('https://example.com/reunion')).toBe('https://example.com/reunion');
    expect(normalizeUrl('ftp://example.com/reunion')).toBeUndefined();
    expect(normalizeUrl('nope')).toBeUndefined();
  });

  it('formats date inputs as YYYY-MM-DD', () => {
    expect(formatDateInput(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('infers selected meeting days from dates', () => {
    expect(inferWeekendMeetingDay(
      new Date(2026, 5, 21),
      { startDate: new Date(2026, 5, 20), endDate: new Date(2026, 5, 21) }
    )).toBe('sunday');

    expect(inferMidweekMeetingDay(
      new Date(2026, 5, 24),
      { startDate: new Date(2026, 5, 22) }
    )).toBe('wednesday');
  });

  it('builds the same draft payload shape used by the form', () => {
    const payload = buildMeetingPayload({
      mode: 'create',
      intent: 'draft',
      startDate: new Date(2026, 5, 20),
      endDate: new Date(2026, 5, 21),
      actorUid: 'user-1',
      resolvedMeetingDate: new Date(2026, 5, 21),
      title: '  ',
      description: 'Descripcion',
      meetingType: 'weekend',
      selectedWeekLabel: '20/06/2026 - 26/06/2026',
      location: 'Salon',
      meetingUrl: 'https://example.com',
      notes: '',
      midweekDetails: toMidweekDetails({ openingSong: '12' }),
      effectiveSections: [],
      cleaningSelectionMode: 'selected',
      selectedCleaningGroups: [{ id: 'group-1', name: 'Grupo 1' }],
    });

    expect(payload).toMatchObject({
      title: 'Reunion del fin de semana',
      description: 'Descripcion',
      type: 'weekend',
      meetingCategory: 'weekend',
      weekLabel: undefined,
      publicationStatus: 'draft',
      location: 'Salon',
      meetingUrl: 'https://example.com',
      notes: undefined,
      cleaningAssignmentMode: 'selected',
      cleaningGroupIds: ['group-1'],
      cleaningGroupNames: ['Grupo 1'],
      attendees: ['user-1'],
      createdBy: 'user-1',
      updatedBy: 'user-1',
    });
    expect(payload).not.toHaveProperty('openingSong');
    expect(payload.startDate).toBeInstanceOf(Timestamp);
    expect(payload.endDate).toBeInstanceOf(Timestamp);
    expect(payload.meetingDate).toBeInstanceOf(Timestamp);
  });
});

describe('días que ya pasaron', () => {
  const today = new Date(2026, 11, 23); // miércoles

  it('bloquea lunes y martes y conserva hoy en adelante', () => {
    const choices = buildMeetingDayChoices(MIDWEEK_MEETING_DAY_OPTIONS, new Date(2026, 11, 21), today);
    expect(choices.filter(({ isPast }) => isPast).map(({ value }) => value)).toEqual(['monday', 'tuesday']);
    expect(resolveOpenMeetingDay(choices, 'monday')).toBe('wednesday');
    expect(resolveOpenMeetingDay(choices, 'friday')).toBe('friday');
  });

  it('no bloquea nada en una semana futura', () => {
    const choices = buildMeetingDayChoices(MIDWEEK_MEETING_DAY_OPTIONS, new Date(2026, 11, 28), today);
    expect(choices.some(({ isPast }) => isPast)).toBe(false);
    expect(resolveOpenMeetingDay(choices, 'monday')).toBe('monday');
  });

  it('en domingo bloquea el sábado', () => {
    const choices = buildMeetingDayChoices(WEEKEND_MEETING_DAY_OPTIONS, new Date(2026, 11, 26), new Date(2026, 11, 27));
    expect(resolveOpenMeetingDay(choices, 'saturday')).toBe('sunday');
  });

  it('sends the midweek details, with blanks so the server can clear them', () => {
    const date = new Date(2026, 5, 24);
    const payload = buildMeetingPayload({
      mode: 'edit', intent: 'draft', startDate: date, endDate: date, actorUid: 'user-1', resolvedMeetingDate: date,
      title: 'Entre semana', description: '', meetingType: 'midweek', selectedWeekLabel: 'Semana', location: '',
      meetingUrl: '', notes: '', midweekDetails: { ...toMidweekDetails(), bibleReading: ' Isaías 1, 2 ', middleSong: '41' },
      effectiveSections: [], cleaningSelectionMode: 'none', selectedCleaningGroups: [],
    });

    expect(payload).toMatchObject({ bibleReading: 'Isaías 1, 2', middleSong: '41', openingPrayer: '', closingSong: '' });
  });
});
