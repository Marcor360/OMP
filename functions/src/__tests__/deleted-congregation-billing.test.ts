/**
 * Pruebas unitarias — Webhook de suscripción tras borrar la congregación.
 *
 * El panel cancela la suscripción y borra la congregación; Stripe avisa después
 * con `customer.subscription.deleted`. Ese aviso no debe recrear el documento.
 */

jest.mock('firebase-functions/v2', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

jest.mock('firebase-admin/firestore', () => ({
  ...jest.requireActual('firebase-admin/firestore'),
  getFirestore: jest.fn(),
}));

import { getFirestore } from 'firebase-admin/firestore';

import { updateCongregationFromSubscription } from '../billing/stripe/billing-state.js';

type FakeRef = { path: string; get: () => Promise<unknown>; collection: (name: string) => unknown };

const buildDb = (existingPaths: string[]) => {
  const written: string[] = [];
  const snapshot = (path: string) => ({ exists: existingPaths.includes(path), data: () => ({}) });
  const docRef = (path: string): FakeRef => ({
    path,
    get: async () => snapshot(path),
    collection: (name) => collectionRef(`${path}/${name}`),
  });
  const collectionRef = (path: string) => ({ doc: (id: string) => docRef(`${path}/${id}`) });
  const writer = {
    get: async (ref: FakeRef) => snapshot(ref.path),
    set: (ref: FakeRef) => written.push(ref.path),
    update: (ref: FakeRef) => written.push(ref.path),
    commit: async () => undefined,
  };
  const db = {
    collection: collectionRef,
    batch: () => writer,
    runTransaction: (run: (transaction: typeof writer) => unknown) => run(writer),
  };
  (getFirestore as jest.Mock).mockReturnValue(db);
  return written;
};

const canceledSubscription = {
  id: 'sub_1',
  status: 'canceled',
  customer: 'cus_1',
  metadata: { congregationId: 'c1' },
};

describe('updateCongregationFromSubscription', () => {
  it('no recrea una congregación borrada', async () => {
    const written = buildDb([]);
    await expect(updateCongregationFromSubscription(canceledSubscription)).resolves.toBeNull();
    expect(written).toEqual([]);
  });

  it('actualiza el estado público y privado de una congregación existente', async () => {
    const written = buildDb(['congregations/c1']);
    await expect(updateCongregationFromSubscription(canceledSubscription)).resolves.toBe('c1');
    expect(written).toEqual(['congregations/c1', 'congregations/c1/private/billing']);
  });
});
