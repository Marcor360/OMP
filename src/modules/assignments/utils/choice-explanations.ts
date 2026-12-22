import type { PlanningAvailability } from '@/functions/src/shared/participation';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

import type { AutomaticRoles } from './automatic-assignments';
import { createParticipationTally, isCandidateForSlot, type OutgoingByDate } from './planning-fairness';
import type { VacancyRow } from './vacancy-diagnostics';

export type ExplainableRow = VacancyRow & {
  /** Los demas puestos se eligieron a mano o venian del programa. */
  automatic?: AutomaticRoles;
};

/**
 * Por que el planificador propuso a una persona:
 * - onlyCandidate: nadie mas podia cubrir el puesto.
 * - fewestAssignments: tenia menos asignaciones ese mes que los demas disponibles.
 * - longestRest: empataba en el mes y llevaba mas tiempo sin participar.
 * - tied: empataba en todo; decidio el orden fijo.
 * - balance: otro iba antes en el reparto; se acomodo la lista completa o esta cambio despues.
 * - outdated: ya no cumple para el puesto porque la lista o su perfil cambiaron despues.
 */
export type ChoiceReason = 'onlyCandidate' | 'fewestAssignments' | 'longestRest' | 'tied' | 'balance' | 'outdated';

export type ChoiceExplanation = {
  reason: ChoiceReason;
  /** Otras asignaciones de la persona en el mes al momento de proponerla. */
  monthlyCount: number;
  /** Personas que podian cubrir el puesto, incluida la elegida. */
  candidateCount: number;
};

export const choiceKey = (meetingId: string, role: HospitalityRoleKey): string => JSON.stringify([meetingId, role]);

type Tally = ReturnType<typeof createParticipationTally>;

function reasonFor(uid: string, candidates: readonly string[], month: string, tally: Tally): ChoiceReason {
  if (!candidates.includes(uid)) return 'outdated';
  const others = candidates.filter(candidate => candidate !== uid);
  if (!others.length) return 'onlyCandidate';
  const count = tally.count(uid, month);
  if (others.some(other => tally.count(other, month) < count)) return 'balance';
  const sameCount = others.filter(other => tally.count(other, month) === count);
  if (!sameCount.length) return 'fewestAssignments';
  const last = tally.lastDate(uid);
  if (sameCount.some(other => tally.lastDate(other) < last)) return 'balance';
  return sameCount.some(other => tally.lastDate(other) === last) ? 'tied' : 'longestRest';
}

/**
 * Repite el reparto en el mismo orden que el motor, partiendo solo de lo elegido a mano,
 * y compara a cada persona propuesta con quienes podian cubrir su puesto en ese momento.
 */
export function explainAutomaticChoices(params: {
  rows: readonly ExplainableRow[];
  users: readonly ActiveCongregationUser[];
  roleKeysFor: (row: VacancyRow) => readonly HospitalityRoleKey[];
  outgoing: OutgoingByDate;
  history?: PlanningAvailability['history'];
}): Map<string, ChoiceExplanation> {
  const { rows, roleKeysFor, outgoing } = params;
  const explanations = new Map<string, ChoiceExplanation>();
  const isAutomatic = (row: ExplainableRow, role: HospitalityRoleKey) => Boolean(row.automatic?.[role] && row.assignments[role]);
  if (!rows.some(row => roleKeysFor(row).some(role => isAutomatic(row, role)))) return explanations;

  const users = [...new Map(params.users.map(user => [user.uid, user])).values()];
  const tally = createParticipationTally(params.history);
  const planned = new Set<string>();
  const assign = (uid: string, date: string) => { tally.record(uid, date); planned.add(uid); };
  const ordered = [...rows].sort((a, b) => a.meetingDate.localeCompare(b.meetingDate) || a.meetingId.localeCompare(b.meetingId));
  for (const row of ordered) {
    for (const role of roleKeysFor(row)) {
      const uid = row.assignments[role];
      if (uid && !isAutomatic(row, role)) assign(uid, row.meetingDate);
    }
  }

  for (const row of ordered) {
    const month = row.meetingDate.slice(0, 7);
    const assignments = { ...row.assignments };
    const roles = roleKeysFor(row).filter(role => isAutomatic(row, role));
    for (const role of roles) delete assignments[role];
    const candidatesFor = (role: HospitalityRoleKey) => users
      .filter(user => isCandidateForSlot(row, assignments, role, user, outgoing, tally, planned))
      .map(user => user.uid);
    const slots = roles
      .map(role => ({ role, options: candidatesFor(role).length }))
      .sort((left, right) => left.options - right.options);
    for (const { role } of slots) {
      const uid = row.assignments[role]!;
      const candidates = candidatesFor(role);
      explanations.set(choiceKey(row.meetingId, role), {
        reason: reasonFor(uid, candidates, month, tally),
        monthlyCount: tally.count(uid, month),
        candidateCount: candidates.length,
      });
      assignments[role] = uid;
      assign(uid, row.meetingDate);
    }
  }
  return explanations;
}
