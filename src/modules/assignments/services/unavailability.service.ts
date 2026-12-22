import { getDoc, getDocs, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import {
  readUnavailablePeriods,
  type UnavailablePeriod,
  type UserUnavailablePeriod,
} from '@/functions/src/shared/unavailability';
import { functions } from '@/src/lib/firebase/app';
import { unavailabilityCollectionRef, unavailabilityDocRef } from '@/src/lib/firebase/refs';

type PeriodPayload = UnavailablePeriod & { userId?: string };

const toCurrentPeriods = (uid: string, value: unknown, todayKey: string): UserUnavailablePeriod[] =>
  readUnavailablePeriods(value)
    .filter((period) => period.endDate >= todayKey)
    .map((period) => ({ uid, ...period }));

export const getMyUnavailablePeriods = async (
  congregationId: string,
  uid: string,
  todayKey: string
): Promise<UserUnavailablePeriod[]> => {
  const snapshot = await getDoc(unavailabilityDocRef(congregationId, uid));
  return toCurrentPeriods(uid, snapshot.data()?.periods, todayKey);
};

/** Solo para quien asigna personas; las reglas rechazan la consulta a los demás. */
export const getCongregationUnavailablePeriods = async (
  congregationId: string,
  todayKey: string
): Promise<UserUnavailablePeriod[]> => {
  const snapshot = await getDocs(
    query(unavailabilityCollectionRef(congregationId), where('lastEndDate', '>=', todayKey))
  );
  return snapshot.docs
    .flatMap((doc) => toCurrentPeriods(doc.id, doc.data().periods, todayKey))
    .sort((left, right) => left.startDate.localeCompare(right.startDate) || left.uid.localeCompare(right.uid));
};

/** `assignedDates`: días del periodo en los que la persona ya tiene asignaciones. */
export const saveUnavailablePeriod = async (payload: PeriodPayload): Promise<{ assignedDates: string[] }> =>
  (await httpsCallable<PeriodPayload, { assignedDates: string[] }>(functions, 'saveUnavailablePeriod')(payload)).data;

export const deleteUnavailablePeriod = async (payload: PeriodPayload): Promise<void> => {
  await httpsCallable<PeriodPayload, unknown>(functions, 'deleteUnavailablePeriod')(payload);
};
