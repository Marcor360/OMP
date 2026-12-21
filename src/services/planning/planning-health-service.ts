import { httpsCallable } from 'firebase/functions';

import { functions } from '@/src/lib/firebase/app';

/** Conteos de las próximas semanas; el backend no devuelve nombres. */
export type PlanningHealth = {
  pendingDrafts: { meetings: number; hospitality: number };
  emptySlots: number;
  meetingsWithEmptySlots: number;
  conflicts: number;
  windowDays: number;
  startDate: string;
  endDate: string;
};

export const getPlanningHealth = async (congregationId: string): Promise<PlanningHealth> => {
  const callable = httpsCallable<{ congregationId: string }, PlanningHealth>(functions, 'getPlanningHealthByManager');
  return (await callable({ congregationId })).data;
};
