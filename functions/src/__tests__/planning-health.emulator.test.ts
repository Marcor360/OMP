import { randomUUID } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { getWeekStartKeyFromTimestamp } from '../meetings-management.js';
import { getPlanningHealthByManager } from '../planning-health.js';

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

describeEmulator('getPlanningHealthByManager', () => {
  const db = getFirestore();
  const congregationId = `planning-health-${randomUUID()}`;
  const adminUid = `${congregationId}-admin`;
  const memberUid = `${congregationId}-member`;
  const foreignAdminUid = `${congregationId}-foreign`;
  const congregation = db.collection('congregations').doc(congregationId);

  const saturday = new Date();
  saturday.setHours(12, 0, 0, 0);
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  const meetingDate = Timestamp.fromDate(saturday);

  const call = (uid: string, targetCongregationId = congregationId) => getPlanningHealthByManager.run({
    auth: { uid, token: { uid } },
    data: { congregationId: targetCongregationId },
  } as Parameters<typeof getPlanningHealthByManager.run>[0]);

  beforeAll(async () => {
    await Promise.all([
      congregation.set({ isActive: true, status: 'active' }),
      db.collection('users').doc(adminUid).set({ congregationId, isActive: true, role: 'admin' }),
      db.collection('users').doc(memberUid).set({ congregationId, isActive: true, role: 'user' }),
      db.collection('users').doc(foreignAdminUid).set({ congregationId: 'other', isActive: true, role: 'admin' }),
      congregation.collection('meetings').doc('weekend').set({
        meetingCategory: 'weekend',
        publicationStatus: 'awaiting_assignments',
        meetingDate,
        chairmanUserId: memberUid,
        sections: [{
          sectionKey: 'watchtower',
          assignments: [
            { assignmentKey: 'conductor', assignmentScope: 'internal', assignees: [] },
            { assignmentKey: 'reader', assignmentScope: 'internal', assignees: [] },
          ],
        }],
      }),
      congregation.collection('outgoingTalks').doc('talk').set({
        congregationId,
        speakerUserId: memberUid,
        status: 'scheduled',
        weekStartDate: getWeekStartKeyFromTimestamp(meetingDate),
      }),
      congregation.collection('hospitalitySchedules').doc('draft').set({
        congregationId,
        status: 'draft',
        startDate: '2099-01-01',
        endDate: '2099-01-31',
      }),
    ]);
  });

  afterAll(() => Promise.all([
    db.recursiveDelete(congregation),
    ...[adminUid, memberUid, foreignAdminUid].map((uid) => db.collection('users').doc(uid).delete()),
  ]));

  it('returns counts for the next four weeks to a manager', async () => {
    await expect(call(adminUid)).resolves.toMatchObject({
      pendingDrafts: { meetings: 1, hospitality: 1 },
      emptySlots: 2,
      meetingsWithEmptySlots: 1,
      conflicts: 1,
      windowDays: 28,
    });
  });

  it('rejects members and managers of another congregation', async () => {
    await expect(call(memberUid)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(call(foreignAdminUid)).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
