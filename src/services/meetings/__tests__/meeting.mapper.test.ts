import { timestampToDate } from '@/src/services/meetings/meeting.mapper';

jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));

describe('timestampToDate', () => {
  it('reads a date without time as that local day', () => {
    expect(timestampToDate('2026-12-06')).toEqual(new Date(2026, 11, 6));
  });

  it('respects the instant of a full ISO date', () => {
    expect(timestampToDate('2026-12-06T16:00:00.000Z')).toEqual(new Date(2026, 11, 6, 10));
  });

  it('converts Firestore timestamps', () => {
    const date = new Date(2026, 11, 6, 10);
    expect(timestampToDate({ toDate: () => date })).toBe(date);
  });

  it.each([null, undefined, '', 'sin fecha', {}])('returns null for %p', (value) => {
    expect(timestampToDate(value)).toBeNull();
  });
});
