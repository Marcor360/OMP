import { randomUUID } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import '../config/firebaseAdmin.js';
import { markDashboardStaleOnMeetingWrite, refreshDashboardSummaries } from '../dashboard-summary.js';

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
const midnight = (dateKey: string) => Timestamp.fromDate(new Date(`${dateKey}T06:00:00.000Z`));

describeEmulator('dashboard summary', () => {
  const db = getFirestore();
  const congregationId = `dashboard-${randomUUID()}`;
  const congregation = db.collection('congregations').doc(congregationId);
  const summary = db.collection('dashboardSummary').doc(congregationId);
  const SIX_AM = new Date('2026-12-16T12:00:00.000Z');
  const NOON = new Date('2026-12-16T18:00:00.000Z');

  const meeting = (dateKey: string, publicationStatus: string) => ({
    congregationId, title: `${publicationStatus} ${dateKey}`, type: 'weekend', meetingCategory: 'weekend',
    publicationStatus, meetingDate: midnight(dateKey), startDate: midnight(dateKey), endDate: midnight(dateKey),
    sections: [{
      sectionKey: 'watchtower', title: 'Atalaya', isEnabled: true,
      assignments: [{
        assignmentKey: 'conductor', title: 'Conductor', assignmentScope: 'internal',
        assignees: [{ id: 'p', assigneeType: 'registeredUser', assigneeUserId: 'u1', assigneeNameSnapshot: 'Ana Reservada' }],
      }],
    }],
  });
  const markStale = () => markDashboardStaleOnMeetingWrite.run(
    { params: { congregationId, meetingId: 'any' } } as unknown as Parameters<typeof markDashboardStaleOnMeetingWrite.run>[0]
  );

  beforeAll(async () => {
    const meetings = congregation.collection('meetings');
    await Promise.all([
      congregation.set({ isActive: true, status: 'active' }),
      db.collection('users').doc(`${congregationId}-u1`).set({ congregationId, isActive: true, role: 'user', displayName: 'Ana' }),
      summary.set({ congregationId, pendingAssignments: [{ assignedToName: 'Ana Reservada' }] }),
      meetings.doc('lastMonth').set(meeting('2026-11-21', 'published')),
      meetings.doc('past').set(meeting('2026-12-05', 'published')),
      meetings.doc('today').set(meeting('2026-12-16', 'published')),
      meetings.doc('draft').set(meeting('2026-12-19', 'awaiting_assignments')),
      meetings.doc('next').set(meeting('2027-01-02', 'published')),
      meetings.doc('today').collection('assignments').doc('task').set({
        congregationId, title: 'Tarea', assignedToName: 'Ana Reservada', status: 'pending', dueDate: midnight('2026-12-16'),
      }),
      ...['2026-11-21', '2026-12-20'].map((dateKey) =>
        meetings.doc('draft').collection('assignments').doc(`old-${dateKey}`).set({
          congregationId, title: 'Tarea antigua', status: 'pending',
          dueDate: { seconds: midnight(dateKey).seconds, nanoseconds: 0 },
        })),
    ]);
  });

  afterAll(() => Promise.all([
    db.recursiveDelete(congregation),
    summary.delete(),
    db.collection('users').doc(`${congregationId}-u1`).delete(),
  ]));

  it('publishes only published meetings and counts, without names', async () => {
    await refreshDashboardSummaries(SIX_AM);
    const data = (await summary.get()).data();

    expect(data?.upcomingMeetings.map(({ id }: { id: string }) => id)).toEqual(['today', 'next']);
    expect(data?.metrics).toEqual({
      totalUsers: 1, activeUsers: 1, totalMeetings: 2, scheduledMeetings: 2,
      totalAssignments: 4, pendingAssignments: 3, completedAssignments: 1, overdueAssignments: 0,
    });
    expect(JSON.stringify(data)).not.toContain('Ana Reservada');
  });

  it('recalculates during the day only after a change', async () => {
    const generatedAt = async () => (await summary.get()).get('generatedAt').toMillis();
    const first = await generatedAt();

    await refreshDashboardSummaries(NOON);
    expect(await generatedAt()).toBe(first);

    await markStale();
    await refreshDashboardSummaries(NOON);
    expect(await generatedAt()).toBeGreaterThan(first);
    expect((await summary.get()).get('stale')).toBe(false);
  });

  it('does not create a summary just because something changed', async () => {
    const missing = `missing-${randomUUID()}`;
    await markDashboardStaleOnMeetingWrite.run(
      { params: { congregationId: missing, meetingId: 'any' } } as unknown as Parameters<typeof markDashboardStaleOnMeetingWrite.run>[0]
    );
    expect((await db.collection('dashboardSummary').doc(missing).get()).exists).toBe(false);
  });
});
