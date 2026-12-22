import { randomUUID } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { saveHospitalityScheduleDraftByManager } from '../planning-schedules.js';

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

const toDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

describeEmulator('hospitality draft revisions', () => {
  const db = getFirestore();
  const congregationId = `draft-revision-${randomUUID()}`;
  const managerA = `${congregationId}-manager-a`;
  const managerB = `${congregationId}-manager-b`;
  const memberId = `${congregationId}-member`;
  const congregation = db.collection('congregations').doc(congregationId);
  const schedules = congregation.collection('hospitalitySchedules');

  const saturday = new Date();
  saturday.setHours(12, 0, 0, 0);
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  const dateKey = toDateKey(saturday);

  const save = (actor: string, extra: Record<string, unknown>) =>
    saveHospitalityScheduleDraftByManager.run({
      auth: { uid: actor, token: { uid: actor } },
      data: {
        congregationId,
        title: 'Lista con versión',
        startDate: dateKey,
        endDate: dateKey,
        optionalRoles: {},
        items: [{ meetingId: 'weekend', meetingDate: dateKey, meetingType: 'weekend', roleKey: 'microphoneOne', userId: memberId }],
        ...extra,
      },
    } as Parameters<typeof saveHospitalityScheduleDraftByManager.run>[0]);

  beforeAll(async () => {
    const manager = { congregationId, isActive: true, role: 'user', servicePosition: 'encargado', serviceDepartment: 'acomodadores_microfonos' };
    await Promise.all([
      congregation.set({ isActive: true, status: 'active' }),
      congregation.collection('meetings').doc('weekend').set({
        meetingDate: Timestamp.fromDate(saturday), meetingCategory: 'weekend', sections: [],
      }),
      db.collection('users').doc(managerA).set(manager),
      db.collection('users').doc(managerB).set(manager),
      db.collection('users').doc(memberId).set({ congregationId, isActive: true, privileges: { isElder: true }, displayName: 'Hermano' }),
    ]);
  });

  beforeEach(() => schedules.doc('draft').set({
    congregationId,
    title: 'Borrador heredado',
    startDate: dateKey,
    endDate: dateKey,
    monthIds: [dateKey.slice(0, 7)],
    totalMeetings: 1,
    status: 'draft',
    createdBy: managerA,
    updatedBy: managerA,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  }));

  afterEach(() => db.recursiveDelete(schedules));

  afterAll(() => Promise.all([
    db.recursiveDelete(congregation),
    ...[managerA, managerB, memberId].map((uid) => db.collection('users').doc(uid).delete()),
  ]));

  it('rejects a save based on a revision another manager already replaced', async () => {
    await expect(save(managerA, { scheduleId: 'draft', expectedRevision: 0 }))
      .resolves.toMatchObject({ ok: true, draftRevision: 1 });
    await expect(save(managerB, { scheduleId: 'draft', expectedRevision: 0 }))
      .rejects.toMatchObject({ code: 'aborted' });
    await expect(save(managerB, { scheduleId: 'draft', expectedRevision: 1 }))
      .resolves.toMatchObject({ ok: true, draftRevision: 2 });
    expect((await schedules.doc('draft').get()).get('updatedBy')).toBe(managerB);
  });

  it('rejects a new draft when another manager already has one for the same range', async () => {
    await expect(save(managerB, { expectedRevision: null })).rejects.toMatchObject({ code: 'aborted' });
    expect((await schedules.doc('draft').get()).get('updatedBy')).toBe(managerA);
  });

  it('keeps saving for clients that do not send a revision', async () => {
    await expect(save(managerB, { scheduleId: 'draft' })).resolves.toMatchObject({ ok: true, draftRevision: 1 });
  });

  it('stores which positions the planner filled and forgets it when the pick becomes manual', async () => {
    const item = { meetingId: 'weekend', meetingDate: dateKey, meetingType: 'weekend', roleKey: 'microphoneOne', userId: memberId };
    const stored = () => schedules.doc('draft').collection('items').doc('weekend-microphoneOne').get();

    await save(managerA, { scheduleId: 'draft', items: [{ ...item, automatic: true }] });
    expect((await stored()).get('automatic')).toBe(true);
    await save(managerA, { scheduleId: 'draft', items: [{ ...item, automatic: 'yes' }] });
    expect((await stored()).data()).not.toHaveProperty('automatic');
  });
});
