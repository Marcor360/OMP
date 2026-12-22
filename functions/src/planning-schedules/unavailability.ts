import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { adminDb } from '../config/firebaseAdmin.js';
import { isUnavailableOn, readUnavailablePeriods, type UnavailablePeriod } from '../shared/unavailability.js';

export const unavailabilityRef = (congregation: DocumentReference, uid: string): DocumentReference =>
  congregation.collection('unavailability').doc(uid);

/** Lee solo a las personas indicadas. Dentro de una transaccion debe ir antes de cualquier escritura. */
export async function readUnavailability(
  congregation: DocumentReference, uids: readonly string[], transaction?: Transaction,
): Promise<Map<string, UnavailablePeriod[]>> {
  const refs = [...new Set(uids)].map(uid => unavailabilityRef(congregation, uid));
  if (!refs.length) return new Map();
  const snapshots = await (transaction ? transaction.getAll(...refs) : adminDb.getAll(...refs));
  return new Map(snapshots.map(snapshot => [snapshot.id, readUnavailablePeriods(snapshot.get('periods'))]));
}

export async function assertAvailable(
  transaction: Transaction | undefined, congregation: DocumentReference,
  entries: readonly { uid: string; date: string; name: string }[],
): Promise<void> {
  const periods = await readUnavailability(congregation, entries.map(entry => entry.uid), transaction);
  const conflict = entries.find(entry => isUnavailableOn(periods.get(entry.uid) ?? [], entry.date));
  if (conflict) {
    throw new HttpsError('failed-precondition', `${conflict.name} no está disponible en esa fecha (${conflict.date}).`);
  }
}
