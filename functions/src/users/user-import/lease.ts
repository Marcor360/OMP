import { randomUUID } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

/** Mayor que el tiempo maximo de la funcion: una ejecucion caida no bloquea a la congregacion. */
const LEASE_MS = 6 * 60_000;

/** Una carga a la vez por congregacion: dos simultaneas no verian los usuarios que crea la otra. */
export const withUserImportLease = async <T>(congregationId: string, run: () => Promise<T>): Promise<T> => {
  const db = getFirestore();
  const ref = db.collection('congregations').doc(congregationId).collection('private').doc('userImport');
  const leaseId = randomUUID();

  await db.runTransaction(async (transaction) => {
    const current = (await transaction.get(ref)).data();
    if (typeof current?.expiresAt === 'number' && current.expiresAt > Date.now()) {
      throw new HttpsError('aborted', 'Otra carga de usuarios está en curso en esta congregación.');
    }
    transaction.set(ref, { leaseId, expiresAt: Date.now() + LEASE_MS });
  });

  try {
    return await run();
  } finally {
    await db.runTransaction(async (transaction) => {
      if ((await transaction.get(ref)).data()?.leaseId === leaseId) transaction.delete(ref);
    });
  }
};
