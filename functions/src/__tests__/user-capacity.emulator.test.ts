import { adminDb } from '../config/firebaseAdmin.js';
import { writeActiveProfile } from '../users/capacity.js';

const suite = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
suite('active user capacity', () => {
  it('admits exactly one of a concurrent creation and reactivation at 99/100', async () => {
    const congregation = adminDb.collection('congregations').doc();
    const congregationId = congregation.id;
    const users = adminDb.collection('users');
    const profile = { congregationId, isActive: true };
    const existing = users.doc();
    const created = users.doc();
    const batch = adminDb.batch();
    batch.set(congregation, { billing: { planKey: 'omp_80', activeUsersLimit: 80 } });
    for (let i = 0; i < 99; i++) batch.set(users.doc(), profile);
    batch.set(existing, { congregationId, isActive: false });
    await batch.commit();
    const results = await Promise.allSettled([
      writeActiveProfile(created, congregationId, profile, 'create'),
      writeActiveProfile(existing, congregationId, profile, 'update'),
    ]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find(result => result.status === 'rejected')).toMatchObject({ reason: { code: 'resource-exhausted' } });
    const count = await users.where('congregationId', '==', congregationId).where('isActive', '==', true).count().get();
    expect(count.data().count).toBe(100);
  }, 30000);
});
