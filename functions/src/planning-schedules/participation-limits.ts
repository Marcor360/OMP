import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { adminDb } from '../config/firebaseAdmin.js';
import type { Participation } from '../shared/participation.js';

interface ProposedParticipation {
  uid: string;
  date: string;
  profile: Participation;
}

/** El maximo mensual cuenta solo las listas de acomodadores; salidas y partes tienen el suyo (monthly-limits.ts). */
export async function enforceParticipationLimits(
  transaction: Transaction, congregation: DocumentReference, proposed: ProposedParticipation[],
  exclude: { scheduleId?: string; itemPath?: string } = {},
) {
  if (!proposed.length) return;
  const months = [...new Set(proposed.map(entry => entry.date.slice(0, 7)))].sort();
  const counts = new Map<string, number>();
  const record = (uid: string, date: string) => {
    const key = date.slice(0, 7) + uid;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  };
  const schedules = await transaction.get(
    congregation.collection('hospitalitySchedules').where('monthIds', 'array-contains-any', months));
  const published = schedules.docs.filter(doc => doc.id !== exclude.scheduleId
    && (doc.get('status') === 'published' || doc.get('publishedAt')));
  const lists = await Promise.all(published.map(doc => transaction.get(doc.ref.collection('items'))));
  for (const list of lists) {
    for (const item of list.docs) {
      if (item.ref.path !== exclude.itemPath && item.get('status') !== 'cancelled') record(item.get('userId'), item.get('meetingDate'));
    }
  }
  const once = new Set<string>();
  for (const { uid, date, profile } of proposed) {
    record(uid, date);
    if (profile.exhausted || counts.get(date.slice(0, 7) + uid)! > profile.monthlyLimit || once.has(uid)) {
      throw new HttpsError('failed-precondition', 'La asignación supera la frecuencia autorizada (' + date + ').');
    }
    if (profile.once) once.add(uid);
  }
  for (const uid of once) {
    transaction.update(adminDb.collection('users').doc(uid), { 'participation.exhausted': true });
  }
}
