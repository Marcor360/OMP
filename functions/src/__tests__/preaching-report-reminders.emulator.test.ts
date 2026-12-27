import { randomUUID } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';

import { adminDb } from '../config/firebaseAdmin.js';
import { remindableReportMonths, shiftReportMonth } from '../preaching-report-months.js';
import { remindCongregationAutomatically, remindMissingPreachingReports } from '../preaching-report-reminders.js';

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

const remind = (uid: string, monthId: unknown) =>
  (remindMissingPreachingReports as unknown as { run: (request: unknown) => Promise<unknown> })
    .run({ data: { monthId }, auth: { uid, token: { uid } } });

describeEmulator('preaching report reminders', () => {
  const congregationId = `reports-${randomUUID()}`;
  const congregation = adminDb.collection('congregations').doc(congregationId);
  const id = (name: string) => `${congregationId}-${name}`;
  const now = new Date();
  const { current, previous } = remindableReportMonths(now);
  const inCharge = { serviceAssignments: [{ position: 'encargado', department: 'predicacion' }] };
  const users = {
    manager: { role: 'supervisor', privileges: { isElder: true }, ...inCharge },
    notElder: { role: 'supervisor', ...inCharge },
    assistant: { role: 'user', privileges: { isElder: true }, serviceAssignments: [{ position: 'auxiliar', department: 'predicacion' }] },
    admin: { role: 'admin' },
    late: { role: 'user' },
    muted: { role: 'user', preachingReportsNotifications: false },
    inactive: { role: 'user', isActive: false },
    foreign: { role: 'user', congregationId: id('other') },
  };
  const submit = (name: string, monthId: string) =>
    congregation.collection(`preachingReports/${monthId}/submissions`).doc(id(name)).set({ userId: id(name) });
  const notices = async () => (await congregation.collection('notifications').get()).docs.map((doc) => doc.data());
  const notified = async () => (await notices()).map(({ userId }) => userId).sort();

  beforeAll(() => Promise.all(Object.entries(users).map(([name, data]) =>
    adminDb.collection('users').doc(id(name)).set({ congregationId, isActive: true, displayName: name, ...data }))));

  beforeEach(async () => {
    await congregation.set({ isActive: true, status: 'active' });
    await Promise.all(['manager', 'notElder', 'assistant'].map((name) => submit(name, previous)));
  });

  afterEach(() => adminDb.recursiveDelete(congregation));
  afterAll(() => Promise.all(Object.keys(users).map((name) => adminDb.collection('users').doc(id(name)).delete())));

  it('notifies only the active members who have not sent that month', async () => {
    await expect(remind(id('manager'), previous)).resolves.toEqual({ missing: 3, reminded: 2 });
    expect(await notified()).toEqual([id('admin'), id('late')].sort());
    expect(await notices()).toContainEqual(expect.objectContaining({
      userId: id('late'), userIds: [id('late')], congregationId, isRead: false, sentBy: id('manager'),
      data: { url: `/(protected)/preaching?reportMonth=${previous}` },
    }));
  });

  it('does not notify the same person twice on the same day', async () => {
    await Promise.all([remind(id('manager'), previous), remind(id('manager'), previous)]);
    await expect(remind(id('manager'), previous)).resolves.toEqual({ missing: 3, reminded: 0 });
    expect(await notified()).toHaveLength(2);
  });

  it('is only for the elder in charge of preaching', async () => {
    for (const name of ['notElder', 'assistant', 'admin', 'late', 'inactive']) {
      await expect(remind(id(name), previous)).rejects.toMatchObject({ code: 'permission-denied' });
    }
    expect(await notices()).toHaveLength(0);
  });

  it('accepts only the months a member can still send', async () => {
    for (const month of [shiftReportMonth(previous, -1), shiftReportMonth(current, 1), '2026-13', 5, undefined]) {
      await expect(remind(id('manager'), month)).rejects.toMatchObject({ code: 'invalid-argument' });
    }
    await expect(remind(id('manager'), current)).resolves.toEqual({ missing: 6, reminded: 5 });
  });

  it('stops when the congregation is paused', async () => {
    await congregation.set({ isActive: false, status: 'inactive' });
    await expect(remind(id('manager'), previous)).rejects.toMatchObject({ code: expect.any(String) });
    expect(await notices()).toHaveLength(0);
  });

  describe('automatic', () => {
    it('reminds the month that is closing, without a sender', async () => {
      await Promise.all(['manager', 'notElder', 'assistant'].map((name) => submit(name, current)));
      await expect(remindCongregationAutomatically(congregationId, now)).resolves.toBe(2);
      const notice = expect.objectContaining({ sentBy: null, data: { url: `/(protected)/preaching?reportMonth=${current}` } });
      expect(await notices()).toEqual([notice, notice]);
    });

    it('stays quiet in a congregation that does not use the reports', async () => {
      await adminDb.recursiveDelete(congregation.collection('preachingReports'));
      await expect(remindCongregationAutomatically(congregationId, now)).resolves.toBe(0);
      expect(await notices()).toHaveLength(0);
    });

    it('waits while the congregation or the whole platform is blocked', async () => {
      await congregation.set({ isActive: false, status: 'inactive' });
      await expect(remindCongregationAutomatically(congregationId, now)).resolves.toBe(0);

      await congregation.set({ isActive: true, status: 'active' });
      const maintenance = adminDb.doc('system/maintenance');
      await maintenance.set({ maintenanceMode: true, startedAt: Timestamp.now() });
      try {
        await expect(remindCongregationAutomatically(congregationId, now)).resolves.toBe(0);
      } finally {
        await maintenance.delete();
      }
      expect(await notices()).toHaveLength(0);
    });

    it('reminds everybody when only the month before was used', async () => {
      await expect(remindCongregationAutomatically(congregationId, now)).resolves.toBe(5);
    });
  });
});
