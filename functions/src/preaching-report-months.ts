import { eventDay } from './shared/event-planning.js';

export const shiftReportMonth = (monthId: string, delta: number): string => {
  const [year, month] = monthId.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
};

const DAY_MS = 86_400_000;

export const isLastDayOfReportMonth = (now: Date): boolean =>
  eventDay(new Date(now.getTime() + DAY_MS)).endsWith('-01');

/** Los únicos meses cuyo informe se puede enviar desde la app. */
export const remindableReportMonths = (now: Date): { current: string; previous: string } => {
  const current = eventDay(now).slice(0, 7);
  return { current, previous: shiftReportMonth(current, -1) };
};
