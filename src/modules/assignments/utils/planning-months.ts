import {
  buildPlanningMeetingCandidates,
  type PlanningMeetingCandidate,
  reconcilePlanningMeetingCandidates,
} from '@/functions/src/shared/planning-meetings';
import type { Meeting } from '@/src/types/meeting';
import { formatDateKey, parseDateKey } from '@/src/utils/dates/date-key';

export type PlanningMonth = {
  /** YYYY-MM */
  id: string;
  /** Primer y último día del mes que caen dentro del periodo elegido. */
  startDate: string;
  endDate: string;
  /** Reuniones de hoy en adelante que ya existen en el mes. */
  existing: number;
  /** Reuniones que se crearían con los días elegidos. */
  missing: number;
};

/** Mismo criterio que classifyMeetingKind en Functions: las reuniones especiales no cuentan. */
export const toPlanningMeeting = (
  meeting: Pick<Meeting, 'type' | 'meetingCategory'>,
  dateKey: string
): PlanningMeetingCandidate | null => {
  if (meeting.meetingCategory === 'midweek' || meeting.type === 'midweek') return { dateKey, meetingType: 'midweek' };
  if (meeting.meetingCategory === 'weekend' || meeting.type === 'weekend') return { dateKey, meetingType: 'weekend' };
  return null;
};

export const buildPlanningMonths = (params: {
  startDate: string;
  endDate: string;
  midweekDay: number;
  weekendDay: number;
  today: string;
  /** Reuniones de las semanas completas que toca el periodo. */
  meetings: readonly PlanningMeetingCandidate[];
}): PlanningMonth[] => {
  const start = parseDateKey(params.startDate);
  const end = parseDateKey(params.endDate);
  if (!start || !end || start > end) return [];
  const { toCreate } = reconcilePlanningMeetingCandidates(buildPlanningMeetingCandidates(params), params.meetings);

  const months: PlanningMonth[] = [];
  for (let first = start; first <= end; first = new Date(first.getFullYear(), first.getMonth() + 1, 1)) {
    const lastOfMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const startDate = formatDateKey(first);
    const endDate = formatDateKey(lastOfMonth < end ? lastOfMonth : end);
    const inMonth = ({ dateKey }: PlanningMeetingCandidate) => dateKey >= startDate && dateKey <= endDate;
    months.push({
      id: startDate.slice(0, 7),
      startDate,
      endDate,
      existing: params.meetings.filter((meeting) => inMonth(meeting) && meeting.dateKey >= params.today).length,
      missing: toCreate.filter(inMonth).length,
    });
  }
  return months;
};

/** Hay un mes del periodo sin ninguna reunión y con fechas por crear. */
export const hasEmptyMonth = (months: readonly PlanningMonth[]): boolean =>
  months.some((month) => month.existing === 0 && month.missing > 0);

/** Periodo de trabajo después de crear: los meses creados más los que ya tenían reuniones. */
export const rangeAfterCreating = (
  months: readonly PlanningMonth[],
  createdIds: readonly string[]
): { startDate: string; endDate: string } | null => {
  const used = months.filter((month) => month.existing > 0 || createdIds.includes(month.id));
  return used.length ? { startDate: used[0].startDate, endDate: used[used.length - 1].endDate } : null;
};

/** "diciembre de 2026" en el idioma de la persona. */
export const planningMonthLabel = (monthId: string, locale: string): string => {
  const date = parseDateKey(`${monthId}-01`);
  return date ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date) : monthId;
};
