import { capitalizeFirst } from '@/src/utils/capitalize-first';
import { formatDateKey } from '@/src/utils/dates/date-key';
import { getMonthBounds, shiftMonth, type DateBounds } from '@/src/utils/dates/month-range';

export const PRINT_MONTH_COUNTS = [1, 2, 3] as const;
export type PrintMonthCount = (typeof PRINT_MONTH_COUNTS)[number];

export type PrintPeriod = DateBounds & {
  startKey: string;
  endKey: string;
  months: PrintMonthCount;
};

export const getPrintPeriod = (firstMonth: Date, months: PrintMonthCount): PrintPeriod => {
  const { startDate } = getMonthBounds(firstMonth);
  const { endDate } = getMonthBounds(shiftMonth(firstMonth, months - 1));
  return { startDate, endDate, startKey: formatDateKey(startDate), endKey: formatDateKey(endDate), months };
};

export const formatMonth = (date: Date, locale: string): string =>
  capitalizeFirst(date.toLocaleDateString(locale, { month: 'long', year: 'numeric' }));

export const formatPrintPeriod = ({ startDate, endDate, months }: PrintPeriod, locale: string): string => {
  if (months === 1) return formatMonth(startDate, locale);
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const first = sameYear
    ? capitalizeFirst(startDate.toLocaleDateString(locale, { month: 'long' }))
    : formatMonth(startDate, locale);
  return `${first} – ${formatMonth(endDate, locale)}`;
};
