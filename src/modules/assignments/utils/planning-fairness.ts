import type { PlanningAvailability } from '@/functions/src/shared/participation';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

import { isEligibleForHospitalityRole } from './hospitality-eligibility';
import { unavailableForRole, type VacancyRow } from './vacancy-diagnostics';

export type OutgoingByDate = Readonly<Record<string, ReadonlySet<string>>>;

/**
 * Conteo de participaciones con el que el planificador reparte los puestos.
 * Lo comparten el motor y la explicacion de sus elecciones para que nunca difieran.
 */
export function createParticipationTally(history: PlanningAvailability['history'] = []) {
  const counts = new Map<string, number>();
  const lastDates = new Map<string, string>();
  const count = (uid: string, month: string): number => counts.get(month + uid) ?? 0;
  const lastDate = (uid: string): string => lastDates.get(uid) ?? '';
  const recordDate = (uid: string, date: string): void => {
    if (date > lastDate(uid)) lastDates.set(uid, date);
  };
  const record = (uid: string, date: string): void => {
    const month = date.slice(0, 7);
    counts.set(month + uid, count(uid, month) + 1);
    recordDate(uid, date);
  };
  /** Menos asignaciones en el mes, luego mas tiempo sin participar, luego un orden fijo. */
  const compare = (month: string) => (left: string, right: string): number =>
    count(left, month) - count(right, month)
    || lastDate(left).localeCompare(lastDate(right))
    || left.localeCompare(right);
  // Una salida a discursar no gasta el maximo de las listas, pero cuenta como participacion reciente.
  for (const entry of history) (entry.talk ? recordDate : record)(entry.uid, entry.date);
  return { count, lastDate, record, compare };
}

/** Autorizado, disponible y sin conflictos ese dia. No revisa los limites de participacion. */
export function isAvailableForSlot(
  row: VacancyRow, assignments: VacancyRow['assignments'], role: HospitalityRoleKey,
  user: ActiveCongregationUser, outgoing: OutgoingByDate,
): boolean {
  return user.isActive && Boolean(user.participation) && isEligibleForHospitalityRole(user, role, row.meetingType)
    && !Object.values(assignments).includes(user.uid) && !unavailableForRole(row, role, user.uid)
    && !(row.meetingType === 'weekend' && outgoing[row.meetingDate]?.has(user.uid));
}

/** Mismo filtro que el motor, incluidos el maximo mensual y la oportunidad unica. */
export function isCandidateForSlot(
  row: VacancyRow, assignments: VacancyRow['assignments'], role: HospitalityRoleKey,
  user: ActiveCongregationUser, outgoing: OutgoingByDate,
  tally: Pick<ReturnType<typeof createParticipationTally>, 'count'>, planned: ReadonlySet<string>,
): boolean {
  return isAvailableForSlot(row, assignments, role, user, outgoing)
    && !(user.participation!.once && planned.has(user.uid))
    && tally.count(user.uid, row.meetingDate.slice(0, 7)) < user.participation!.monthlyLimit;
}
