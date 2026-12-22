import type { HospitalityPlanningRow } from '../hooks/useHospitalityScheduleBuilder';
import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

/** Puestos que llenó el planificador. Un puesto sin marca se considera elegido a mano. */
export type AutomaticRoles = Partial<Record<HospitalityRoleKey, true>>;

const roleKeys = (value: object) => Object.keys(value) as HospitalityRoleKey[];

/** Cambia un puesto y su origen juntos, para que la marca nunca describa a otra persona. */
export function assignRole(
  row: HospitalityPlanningRow, role: HospitalityRoleKey, userId: string | undefined, isAutomatic = false
): HospitalityPlanningRow {
  const automatic = { ...row.automatic };
  if (userId && isAutomatic) automatic[role] = true;
  else delete automatic[role];
  return { ...row, assignments: { ...row.assignments, [role]: userId }, automatic };
}

/** Marca los puestos vacíos en `before` que el planificador llenó en `after`. */
export function markAutomatic(
  before: HospitalityPlanningRow[], after: HospitalityPlanningRow[]
): HospitalityPlanningRow[] {
  const previous = new Map(before.map(row => [row.meetingId, row.assignments]));
  return after.map(row => {
    const automatic = { ...row.automatic };
    for (const role of roleKeys(row.assignments)) {
      if (row.assignments[role] && !previous.get(row.meetingId)?.[role]) automatic[role] = true;
    }
    return { ...row, automatic };
  });
}

/** Libera solo lo automático. Si la reunión ya trae a alguien en ese puesto, vuelve a esa persona. */
export function clearAutomatic(rows: HospitalityPlanningRow[]): HospitalityPlanningRow[] {
  return rows.map(row => roleKeys(row.automatic ?? {}).reduce(
    (next, role) => assignRole(next, role, row.meetingSelections?.[role]), row
  ));
}

export function countAutomatic(
  rows: HospitalityPlanningRow[], roleKeysFor: (row: HospitalityPlanningRow) => HospitalityRoleKey[]
): number {
  return rows.reduce((total, row) => total + roleKeysFor(row).filter(role => row.automatic?.[role]).length, 0);
}
