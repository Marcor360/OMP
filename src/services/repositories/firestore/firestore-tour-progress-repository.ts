import { getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';

import { db } from '@/src/lib/firebase/app';
import { tourProgressDocRef } from '@/src/lib/firebase/refs';
import { logFirestoreRead } from '@/src/services/firebase/firestore-debug';
import type { TourProgressRepository } from '@/src/services/repositories/ports/tour-progress-repository.port';

const SCHEMA_VERSION = 1;

export const firestoreTourProgressRepository: TourProgressRepository = {
  read: async (uid) => {
    const snapshot = await getDocFromServer(tourProgressDocRef(uid));
    logFirestoreRead('tour-progress', 'server');
    return snapshot.data() ?? null;
  },

  merge: (uid, combine) =>
    runTransaction(db, async (transaction) => {
      const ref = tourProgressDocRef(uid);
      const snapshot = await transaction.get(ref);
      const merged = combine(snapshot.data() ?? null);
      transaction.set(ref, { ...merged, schemaVersion: SCHEMA_VERSION, updatedAt: serverTimestamp() });
      return merged;
    }),
};
