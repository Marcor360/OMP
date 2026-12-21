import { Timestamp, getFirestore } from 'firebase-admin/firestore';

import { publishCleaningScheduleByManager, publishHospitalityScheduleByManager } from '../planning-schedules.js';

const emulatorAvailable = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const describeEmulator = emulatorAvailable ? describe : describe.skip;
const congregationId = `publish-race-${Date.now().toString(36)}`;
const adminId = `${congregationId}-admin`;
const db = getFirestore();
const congregationRef = db.collection('congregations').doc(congregationId);
jest.setTimeout(30_000);

type CallableLike = {
  run: (request: { data: Record<string, unknown>; auth: { uid: string; token: Record<string, unknown> } }) => Promise<unknown>;
};
const publish = (callable: unknown, scheduleId: string) =>
  (callable as CallableLike).run({
    data: { congregationId, scheduleId, syncMeetings: false },
    auth: { uid: adminId, token: { uid: adminId } },
  });

const draft = (scheduleId: string, startDate: string, endDate: string) => ({
  congregationId, title: scheduleId, startDate, endDate,
  monthIds: [...new Set([startDate.slice(0, 7), endDate.slice(0, 7)])],
  totalMeetings: 0, status: 'draft', createdBy: adminId, updatedBy: adminId,
  createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
});

describeEmulator('schedule publication under concurrency', () => {
  const seeded: { collection: 'cleaningSchedules' | 'hospitalitySchedules'; id: string }[] = [
    { collection: 'hospitalitySchedules', id: 'hosp-a' },
    { collection: 'hospitalitySchedules', id: 'hosp-b' },
    { collection: 'cleaningSchedules', id: 'clean-a' },
    { collection: 'cleaningSchedules', id: 'clean-b' },
  ];

  beforeAll(async () => {
    await congregationRef.set({ isActive: true, status: 'active' });
    await db.collection('users').doc(adminId).set({ congregationId, isActive: true, role: 'admin' });
    await Promise.all([
      congregationRef.collection('hospitalitySchedules').doc('hosp-a').set(draft('hosp-a', '2030-01-05', '2030-01-19')),
      congregationRef.collection('hospitalitySchedules').doc('hosp-b').set(draft('hosp-b', '2030-01-12', '2030-01-26')),
      congregationRef.collection('cleaningSchedules').doc('clean-a').set(draft('clean-a', '2030-02-02', '2030-02-16')),
      congregationRef.collection('cleaningSchedules').doc('clean-b').set(draft('clean-b', '2030-02-09', '2030-02-23')),
    ]);
  });

  afterAll(async () => {
    await Promise.all(seeded.map(({ collection, id }) => congregationRef.collection(collection).doc(id).delete()));
    await db.collection('users').doc(adminId).delete();
    await congregationRef.delete();
  });

  const publishedIds = async (collection: 'cleaningSchedules' | 'hospitalitySchedules') =>
    (await congregationRef.collection(collection).where('status', '==', 'published').get()).docs.map(doc => doc.id);

  it.each([
    ['hospitalitySchedules', publishHospitalityScheduleByManager, ['hosp-a', 'hosp-b']],
    ['cleaningSchedules', publishCleaningScheduleByManager, ['clean-a', 'clean-b']],
  ] as const)('publishes only one of two overlapping %s drafts', async (collection, callable, ids) => {
    const results = await Promise.allSettled(ids.map(id => publish(callable, id)));

    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const [rejected] = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(rejected.reason).toMatchObject({ code: 'already-exists' });
    expect(await publishedIds(collection)).toHaveLength(1);
  });

  it('treats a repeated publication of the same list as a no-op', async () => {
    const [published] = await publishedIds('cleaningSchedules');
    const before = (await congregationRef.collection('cleaningSchedules').doc(published).get()).get('publishedAt');
    await expect(publish(publishCleaningScheduleByManager, published)).resolves.toMatchObject({ ok: true });
    const after = (await congregationRef.collection('cleaningSchedules').doc(published).get()).get('publishedAt');
    expect(after.isEqual(before)).toBe(true);
  });
});
