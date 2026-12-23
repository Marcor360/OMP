import { randomUUID } from 'node:crypto';

const listUsers = jest.fn();
jest.mock('firebase-admin/auth', () => ({ getAuth: () => ({ listUsers }) }));

import { adminDb } from '../config/firebaseAdmin.js';
import { recordUsageHour, USAGE_COLLECTION } from '../usage-metrics.js';

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

describeEmulator('recordUsageHour', () => {
  it('guarda totales por congregación, conserva las demás horas y no recalcula una hora ya medida', async () => {
    const [north, south] = [randomUUID(), randomUUID()];
    const uids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const users = adminDb.collection('users');
    const day = adminDb.collection(USAGE_COLLECTION).doc('2031-03-04');
    const activeAt = (uid: string, lastRefreshTime: string) => ({ uid, metadata: { lastRefreshTime } });
    listUsers.mockImplementation(async (_size: number, token?: string) => (token
      ? { users: [activeAt(uids[2], '2031-03-04T16:40:00Z'), activeAt(uids[3], '2031-03-04T12:00:00Z')] }
      : { users: [activeAt(uids[0], '2031-03-04T16:10:00Z'), activeAt(uids[1], '2031-03-04T16:20:00Z'), activeAt('sin-perfil', '2031-03-04T16:20:00Z')], pageToken: 'next' }));
    try {
      await Promise.all([
        ...uids.map((uid, index) => users.doc(uid).set({ congregationId: index < 2 ? north : south })),
        day.set({ hours: { '09': { [north]: 5 } } }),
      ]);

      expect(await recordUsageHour(new Date('2031-03-04T17:00:00Z')))
        .toEqual({ date: '2031-03-04', hour: '10', activeUsers: 3 });

      // Al reintentar, todos renovaron ya su sesión en la hora siguiente.
      listUsers.mockResolvedValue({ users: uids.map((uid) => activeAt(uid, '2031-03-04T17:01:00Z')) });
      expect(await recordUsageHour(new Date('2031-03-04T17:05:00Z'))).toBeNull();
      expect((await day.get()).get('hours')).toEqual({ '09': { [north]: 5 }, '10': { [north]: 2, [south]: 1 } });
    } finally {
      await Promise.all([day.delete(), ...uids.map((uid) => users.doc(uid).delete())]);
    }
  }, 30_000);
});
