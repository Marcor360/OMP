import { formatDateKey } from '@/src/utils/dates/date-key';

export type DateBounds = { startDate: Date; endDate: Date };

const endOfDay = (year: number, month: number, day: number): Date =>
  new Date(year, month, day, 23, 59, 59, 999);

export const getMonthBounds = (date: Date): DateBounds => ({
  startDate: new Date(date.getFullYear(), date.getMonth(), 1),
  endDate: endOfDay(date.getFullYear(), date.getMonth() + 1, 0),
});

export const getMonthKeys = (date: Date): { rangeStart: string; rangeEnd: string } => {
  const { startDate, endDate } = getMonthBounds(date);
  return { rangeStart: formatDateKey(startDate), rangeEnd: formatDateKey(endDate) };
};

export const shiftMonth = (date: Date, months: number): Date =>
  new Date(date.getFullYear(), date.getMonth() + months, 1);

/** El mes en curso y, al final del mes, los días siguientes que ya tocan pronto. */
export const getMonthWithUpcomingDays = (today: Date, upcomingDays: number): DateBounds => {
  const month = getMonthBounds(today);
  const upcoming = endOfDay(today.getFullYear(), today.getMonth(), today.getDate() + upcomingDays);
  return { startDate: month.startDate, endDate: upcoming > month.endDate ? upcoming : month.endDate };
};
