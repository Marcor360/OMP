import type { PlanningAvailability } from '@/functions/src/shared/participation';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

import { isEligibleForHospitalityRole } from './hospitality-eligibility';

/** Subconjunto de HospitalityPlanningRow que necesita el diagnostico (sin dependencia circular con el hook). */
export type VacancyRow = {
  meetingId: string;
  meetingDate: string;
  meetingType: 'midweek' | 'weekend';
  program?: { readers: ReadonlySet<string>; opening: ReadonlySet<string> };
  chairmanUserId?: string;
  /** Personas con una ausencia registrada ese día. */
  unavailable?: ReadonlySet<string>;
  assignments: Partial<Record<HospitalityRoleKey, string>>;
};

/**
 * Motivo verificable por el que un puesto queda sin cubrir, en orden de
 * restriccion dura. Nunca incluye datos personales: solo el codigo.
 * - noAuthorized: nadie activo tiene autorizacion para el puesto.
 * - participationLimit: los autorizados agotaron su frecuencia mensual o su oportunidad unica.
 * - unavailable: los restantes marcaron que no están disponibles ese dia.
 * - meetingConflict: los restantes ya ocupan otro puesto, presiden o tienen parte incompatible.
 * - outgoingTalk: los restantes tienen discurso fuera ese fin de semana.
 * - available: alguien puede cubrirlo ahora; no ocurre justo despues de completar los vacios, porque el
 *   planificador nunca deja un puesto que una persona libre podia tomar.
 */
export type VacancyReason = 'noAuthorized' | 'participationLimit' | 'unavailable' | 'meetingConflict' | 'outgoingTalk' | 'available';

export type VacancyDiagnostic = {
  meetingId: string;
  meetingDate: string;
  roleKey: HospitalityRoleKey;
  reason: VacancyReason;
};

/** Conflicto propio de la reunion: ausencias, presidencia y partes del programa simultaneas. */
export function unavailableForRole(row: VacancyRow, role: HospitalityRoleKey, uid: string): boolean {
  if (row.unavailable?.has(uid)) return true;
  if (row.chairmanUserId && (role === 'chairman' ? uid !== row.chairmanUserId : uid === row.chairmanUserId)) return true;
  if (role.startsWith('microphone')) return Boolean(row.program?.readers.has(uid));
  if (role.startsWith('attendant')) return Boolean(row.program?.opening.has(uid));
  return false;
}

export function explainHospitalityVacancies(params: {
  rows: readonly VacancyRow[];
  users: readonly ActiveCongregationUser[];
  roleKeysFor: (row: VacancyRow) => readonly HospitalityRoleKey[];
  outgoing: Readonly<Record<string, ReadonlySet<string>>>;
  history?: PlanningAvailability['history'];
}): VacancyDiagnostic[] {
  const monthlyCount = new Map<string, number>();
  const assignedInPeriod = new Set<string>();
  const record = (uid: string, date: string) => {
    const key = date.slice(0, 7) + uid;
    monthlyCount.set(key, (monthlyCount.get(key) ?? 0) + 1);
  };
  for (const entry of params.history ?? []) if (!entry.talk) record(entry.uid, entry.date);
  for (const row of params.rows) {
    for (const uid of Object.values(row.assignments)) {
      if (!uid) continue;
      record(uid, row.meetingDate);
      assignedInPeriod.add(uid);
    }
  }

  const ordered = [...params.rows].sort((a, b) =>
    a.meetingDate.localeCompare(b.meetingDate) || a.meetingId.localeCompare(b.meetingId));
  return ordered.flatMap(row => params.roleKeysFor(row)
    .filter(role => !row.assignments[role])
    .map(role => {
      let pool = params.users.filter(user => user.isActive && user.participation && isEligibleForHospitalityRole(user, role, row.meetingType));
      if (!pool.length) return { role, reason: 'noAuthorized' as const };
      const month = row.meetingDate.slice(0, 7);
      pool = pool.filter(user => {
        const profile = user.participation!;
        return !profile.exhausted && !(profile.once && assignedInPeriod.has(user.uid))
          && (monthlyCount.get(month + user.uid) ?? 0) < profile.monthlyLimit;
      });
      if (!pool.length) return { role, reason: 'participationLimit' as const };
      pool = pool.filter(user => !row.unavailable?.has(user.uid));
      if (!pool.length) return { role, reason: 'unavailable' as const };
      const assigned = new Set(Object.values(row.assignments));
      pool = pool.filter(user => !assigned.has(user.uid) && !unavailableForRole(row, role, user.uid));
      if (!pool.length) return { role, reason: 'meetingConflict' as const };
      const away = row.meetingType === 'weekend' ? params.outgoing[row.meetingDate] : undefined;
      if (away && pool.every(user => away.has(user.uid))) return { role, reason: 'outgoingTalk' as const };
      return { role, reason: 'available' as const };
    })
    .map(({ role, reason }) => ({ meetingId: row.meetingId, meetingDate: row.meetingDate, roleKey: role, reason })));
}
