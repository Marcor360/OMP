import { normalizePlanLimit } from '../shared/plan-limits.js';
import { FieldValue, getFirestore, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
export { normalizePlanLimit } from '../shared/plan-limits.js';
import type { BillingPlanKey } from './types.js';

export const isBillingPlanKey = (value: unknown): value is BillingPlanKey =>
  value === 'omp_80' || value === 'omp_150' || value === 'omp_250';

export const normalizePlanKey = (value: unknown): BillingPlanKey => {
  if (isBillingPlanKey(value)) return value;
  if (value === 'complete') return 'omp_250';
  if (value === 'intermediate') return 'omp_150';
  if (value === 'basic') return 'omp_80';
  return 'omp_80';
};


export const asPlainRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;

export const resolvePlanKeyFromData = (
  congregationData: Record<string, unknown>,
  privatePlan: Record<string, unknown>
): BillingPlanKey => {
  const billing = asPlainRecord(congregationData.billing);
  return normalizePlanKey(
    billing?.planKey ??
      congregationData.planKey ??
      privatePlan.planKey ??
      privatePlan.planId
  );
};

const resolveActiveUsersLimit = async (transaction: Transaction, congregationId: string): Promise<number> => {
  const db = getFirestore();
  const congregationRef = db.collection('congregations').doc(congregationId);
  const [congregationSnap, privatePlanSnap] = await Promise.all([
    transaction.get(congregationRef),
    transaction.get(congregationRef.collection('private').doc('plan')),
  ]);
  const congregationData = congregationSnap.exists
    ? congregationSnap.data() as Record<string, unknown>
    : {};
  const privatePlan = privatePlanSnap.exists ? privatePlanSnap.data() as Record<string, unknown> : {};
  const billing = asPlainRecord(congregationData.billing);
  const planKey = resolvePlanKeyFromData(congregationData, privatePlan);

  return normalizePlanLimit(
    billing?.activeUsersLimit ??
      billing?.userLimit ??
      congregationData.activeUsersLimit ??
      congregationData.userLimit ??
      privatePlan.activeUsersLimit ??
      privatePlan.userLimit,
    planKey
  );
};

export const readActiveUsersLimit = (congregationId: string): Promise<number> =>
  getFirestore().runTransaction((transaction) => resolveActiveUsersLimit(transaction, congregationId), { readOnly: true });

export async function writeActiveProfile(
  ref: DocumentReference, congregationId: string, data: Record<string, unknown>, mode: 'create' | 'update'
) {
  const db = getFirestore();
  const lock = db.collection('congregations').doc(congregationId).collection('private').doc('activeUserCapacity');
  await db.runTransaction(async transaction => {
    const current = await transaction.get(ref);
    if (mode === 'update' && current.get('congregationId') !== congregationId) {
      throw new HttpsError('failed-precondition', 'El usuario ya no pertenece a esta congregación.');
    }
    if (current.get('isActive') !== true) {
      // All admissions contend on one document, including when the active set is empty.
      await transaction.get(lock);
      const limit = await resolveActiveUsersLimit(transaction, congregationId);
      const active = db.collection('users').where('congregationId', '==', congregationId).where('isActive', '==', true);
      const total = (await transaction.get(active.count())).data().count;
      if (total >= limit) {
        throw new HttpsError('resource-exhausted', `La congregación tiene ${total} usuarios activos y su plan permite ${limit}. No quedan lugares disponibles.`);
      }
      transaction.set(lock, { updatedAt: FieldValue.serverTimestamp() });
    }
    if (mode === 'create') transaction.create(ref, data);
    else transaction.update(ref, data);
  });
}
