import { requiresElderOrServant, resolveMeetingPart, type MeetingPart } from '@/functions/src/shared/meeting-parts';
import { isElderOrServant } from '@/functions/src/shared/privileges';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';

/** El servidor aplica la misma regla al guardar (assertNewLeadersAppointed). */
export const canLeadMeetingPart = (
  user: Pick<ActiveCongregationUser, 'isElder' | 'isMinisterialServant'>, part: MeetingPart | undefined
): boolean => !part || !requiresElderOrServant(part) || isElderOrServant(user);

export const isReservedPart = (assignment: Parameters<typeof resolveMeetingPart>[0]): boolean => {
  const part = resolveMeetingPart(assignment);
  return Boolean(part && requiresElderOrServant(part));
};
