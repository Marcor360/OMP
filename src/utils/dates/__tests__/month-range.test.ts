import { formatDateKey } from '../date-key';
import { getMonthKeys, getMonthWithUpcomingDays, shiftMonth } from '../month-range';

it('covers the whole month, including leap years', () => {
  expect(getMonthKeys(new Date(2028, 1, 10))).toEqual({ rangeStart: '2028-02-01', rangeEnd: '2028-02-29' });
});

it('moves between years without skipping short months', () => {
  expect(getMonthKeys(shiftMonth(new Date(2026, 11, 31), 1)).rangeStart).toBe('2027-01-01');
  expect(getMonthKeys(shiftMonth(new Date(2026, 2, 31), -1)).rangeStart).toBe('2026-02-01');
});

it('only extends the month when the upcoming days leave it', () => {
  const end = (today: Date) => formatDateKey(getMonthWithUpcomingDays(today, 7).endDate);
  expect(end(new Date(2026, 11, 10))).toBe('2026-12-31');
  expect(end(new Date(2026, 11, 28))).toBe('2027-01-04');
});
