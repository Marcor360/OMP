/**
 * Qué reuniones faltan en un periodo. Lo usan la app (para preguntar antes de
 * crear) y las Functions (para crear), así que ambas cuentan lo mismo.
 * Trabaja con fechas YYYY-MM-DD, sin horas ni zona horaria.
 */
export type PlanningMeetingType = 'midweek' | 'weekend';
export type PlanningMeetingCandidate = { dateKey: string; meetingType: PlanningMeetingType };

export const DEFAULT_PLANNING_TIME_ZONE = 'America/Mexico_City';

const DAY_MS = 24 * 60 * 60 * 1000;
const toUtc = (dateKey: string): Date => new Date(`${dateKey}T00:00:00.000Z`);
const toKey = (time: number): string => new Date(time).toISOString().slice(0, 10);

export const addDaysToDateKey = (dateKey: string, days: number): string =>
  toKey(toUtc(dateKey).getTime() + days * DAY_MS);

/** Lunes de la semana de una fecha. */
export const planningWeekStart = (dateKey: string): string =>
  addDaysToDateKey(dateKey, -((toUtc(dateKey).getUTCDay() + 6) % 7));

/** Solo puede haber una reunión de cada tipo por semana, sin importar el día. */
export const planningWeekKey = ({ dateKey, meetingType }: PlanningMeetingCandidate): string =>
  `${planningWeekStart(dateKey)}::${meetingType}`;

export const buildPlanningMeetingCandidates = (params: {
  startDate: string;
  endDate: string;
  midweekDay: number;
  weekendDay: number;
  today: string;
}): PlanningMeetingCandidate[] => {
  const candidates: PlanningMeetingCandidate[] = [];
  const first = params.startDate > params.today ? params.startDate : params.today;
  for (let dateKey = first; dateKey <= params.endDate; dateKey = addDaysToDateKey(dateKey, 1)) {
    const weekday = toUtc(dateKey).getUTCDay();
    if (weekday === params.midweekDay) candidates.push({ dateKey, meetingType: 'midweek' });
    if (weekday === params.weekendDay) candidates.push({ dateKey, meetingType: 'weekend' });
  }
  return candidates;
};

export const reconcilePlanningMeetingCandidates = (
  candidates: readonly PlanningMeetingCandidate[],
  existing: readonly PlanningMeetingCandidate[]
): { toCreate: PlanningMeetingCandidate[]; createdMidweek: number; createdWeekend: number; existing: number } => {
  const existingWeeks = new Set(existing.map(planningWeekKey));
  const toCreate = candidates.filter((candidate) => !existingWeeks.has(planningWeekKey(candidate)));
  const createdMidweek = toCreate.filter(({ meetingType }) => meetingType === 'midweek').length;
  return {
    toCreate,
    createdMidweek,
    createdWeekend: toCreate.length - createdMidweek,
    existing: candidates.length - toCreate.length,
  };
};
