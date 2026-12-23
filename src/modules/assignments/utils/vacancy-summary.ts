import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

import type { VacancyDiagnostic, VacancyReason } from './vacancy-diagnostics';

export type VacancyGroup = {
  reason: VacancyReason;
  count: number;
  roles: { roleKey: HospitalityRoleKey; dates: string[] }[];
};

/** Junta los puestos vacíos por motivo y puesto, para no repetir una línea por fecha. */
export const summarizeVacancies = (vacancies: readonly VacancyDiagnostic[]): VacancyGroup[] => {
  const groups = new Map<VacancyReason, Map<HospitalityRoleKey, string[]>>();
  for (const { reason, roleKey, meetingDate } of vacancies) {
    const roles = groups.get(reason) ?? new Map<HospitalityRoleKey, string[]>();
    roles.set(roleKey, [...(roles.get(roleKey) ?? []), meetingDate]);
    groups.set(reason, roles);
  }
  return [...groups]
    .map(([reason, roles]) => ({
      reason,
      count: [...roles.values()].reduce((total, dates) => total + dates.length, 0),
      roles: [...roles].map(([roleKey, dates]) => ({ roleKey, dates })),
    }))
    .sort((left, right) => right.count - left.count);
};
