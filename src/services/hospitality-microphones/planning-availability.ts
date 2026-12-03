import { httpsCallable } from 'firebase/functions';

import { functions } from '@/src/lib/firebase/app';
import type { PlanningAvailability } from '@/functions/src/shared/participation';

export async function getPlanningAvailability(congregationId: string, startDate: string, endDate: string, scheduleId?: string) {
  const call = httpsCallable<{ congregationId: string; startDate: string; endDate: string; scheduleId?: string }, PlanningAvailability>(
    functions, 'getHospitalityPlanningAvailability'
  );
  return (await call({ congregationId, startDate, endDate, ...(scheduleId ? { scheduleId } : {}) })).data;
}
