import {
  addUnavailablePeriod,
  isUnavailableOn,
  readUnavailablePeriods,
  unavailableUserIdsOn,
} from '../shared/unavailability.js';

const period = (startDate: string, endDate: string) => ({ startDate, endDate });

describe('unavailable periods', () => {
  it('includes both ends of the period', () => {
    const periods = [period('2027-01-05', '2027-01-08')];
    expect(['2027-01-04', '2027-01-05', '2027-01-08', '2027-01-09'].map(day => isUnavailableOn(periods, day)))
      .toEqual([false, true, true, false]);
  });

  it('merges overlapping periods, keeps the rest sorted and does not mutate the input', () => {
    const current = [period('2027-02-01', '2027-02-03'), period('2027-01-01', '2027-01-10')];
    expect(addUnavailablePeriod(current, period('2027-01-05', '2027-01-20')))
      .toEqual([period('2027-01-01', '2027-01-20'), period('2027-02-01', '2027-02-03')]);
    expect(current[1]).toEqual(period('2027-01-01', '2027-01-10'));
  });

  it('ignores malformed stored values', () => {
    expect(readUnavailablePeriods(undefined)).toEqual([]);
    expect(readUnavailablePeriods([null, { startDate: '2027-01-02' }, period('2027-01-03', '2027-01-01'), period('2027-01-01', '2027-01-01')]))
      .toEqual([period('2027-01-01', '2027-01-01')]);
  });

  it('lists who is away on a day and tolerates servers without the field', () => {
    const periods = [{ uid: 'a', ...period('2027-01-01', '2027-01-02') }, { uid: 'b', ...period('2027-01-02', '2027-01-03') }];
    expect([...unavailableUserIdsOn(periods, '2027-01-03')]).toEqual(['b']);
    expect(unavailableUserIdsOn(undefined, '2027-01-03').size).toBe(0);
  });
});
