import { readMeetingParts, type MeetingPart } from '@/functions/src/shared/meeting-parts';
import { readMonthlyLimits, type MonthlyLimits } from '@/functions/src/shared/monthly-limits';
import { readParticipation } from '@/functions/src/shared/participation';
import { getActiveUsers } from '@/src/services/users/users-service';

export interface ActiveCongregationUser {
  participation?: ReturnType<typeof readParticipation>;
  gender?: 'masculino' | 'femenino';
  meetingParts?: MeetingPart[];
  monthlyLimits?: MonthlyLimits;
  uid: string;
  displayName: string;
  email?: string;
  role?: string;
  congregationId: string;
  isActive: boolean;
  isElder: boolean;
  isMinisterialServant: boolean;
}

const normalizeText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const computeDisplayName = (uid: string, data: Record<string, unknown>): string => {
  const displayName = normalizeText(data.displayName);
  if (displayName) return displayName;

  const firstName = normalizeText(data.firstName);
  const lastName = normalizeText(data.lastName);
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
  if (fullName.length > 0) return fullName;

  const email = normalizeText(data.email);
  if (email) return email;

  return uid;
};

const isActiveUserRecord = (data: Record<string, unknown>): boolean => {
  if (typeof data.isActive === 'boolean') return data.isActive;
  if (typeof data.active === 'boolean') return data.active;
  if (data.status === 'active') return true;
  if (data.status === 'inactive' || data.status === 'suspended') return false;

  // Legacy fallback: if status fields are absent, treat record as active.
  return true;
};

const toActiveUser = (uid: string, data: Record<string, unknown>): ActiveCongregationUser => ({
  uid,
  participation: readParticipation(data.participation),
  gender: data.gender === 'masculino' || data.gender === 'femenino' ? data.gender : undefined,
  meetingParts: readMeetingParts(data.meetingParts),
  monthlyLimits: readMonthlyLimits(data.monthlyLimits),
  displayName: computeDisplayName(uid, data),
  email: normalizeText(data.email),
  role: normalizeText(data.role),
  congregationId: normalizeText(data.congregationId) ?? '',
  isActive: isActiveUserRecord(data),
  isElder:
    typeof data.isElder === 'boolean'
      ? data.isElder
      : typeof data.privileges === 'object' &&
          data.privileges !== null &&
          (data.privileges as Record<string, unknown>).isElder === true,
  isMinisterialServant:
    typeof data.isMinisterialServant === 'boolean'
      ? data.isMinisterialServant
      : typeof data.privileges === 'object' &&
          data.privileges !== null &&
          (data.privileges as Record<string, unknown>).isMinisterialServant === true,
});

const sortByDisplayName = (items: ActiveCongregationUser[]): ActiveCongregationUser[] =>
  [...items].sort((left, right) => left.displayName.localeCompare(right.displayName, 'es'));

export const getActiveCongregationUsers = async (
  congregationId: string,
  options?: { forceServer?: boolean }
): Promise<ActiveCongregationUser[]> => {
  if (!congregationId || typeof congregationId !== 'string') {
    return [];
  }

  const users = options ? await getActiveUsers(congregationId, options) : await getActiveUsers(congregationId);
  return sortByDisplayName(
    users
      .map((user): { id: string; data: Record<string, unknown> } => ({ id: user.uid, data: { ...user } }))
      .filter((entry) => isActiveUserRecord(entry.data) && entry.data.congregationId === congregationId)
      .map((entry) => toActiveUser(entry.id, entry.data))
  );
};
