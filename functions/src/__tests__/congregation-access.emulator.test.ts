import type { CallableRequest } from 'firebase-functions/v2/https';

import { listCleaningGroupMembersPageForCurrentUser, listCleaningGroupsForCurrentUser } from '../cleaning.js';
import { adminDb } from '../config/firebaseAdmin.js';
import { refreshDashboardSummaryForCurrentCongregation } from '../dashboard-summary.js';
import { createMeetingByManager, getMeetingAssignmentSaveStatus, getMeetingWorkReview } from '../meetings-management.js';
import { getPlanningHealthByManager } from '../planning-health.js';
import { getHospitalityPlanningAvailability, publishHospitalityScheduleByManager } from '../planning-schedules.js';
import { assertAdministrativeBillingAccess, assertCongregationAccess } from '../users/authorization.js';
import { disableUserByAdmin, updateUserByAdmin, updateUserPasswordByAdmin } from '../users/admin-handlers.js';
import {
  listOrgChartUsersForCurrentCongregation,
  listUsersForCurrentCongregation,
  listUsersPageForCurrentCongregation,
} from '../users/list-handlers.js';
import { deleteUnavailablePeriod, saveUnavailablePeriod } from '../unavailability.js';

jest.setTimeout(30_000);

const suite = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
const BLOCKED_MESSAGE = 'El acceso de la congregacion esta en pausa, bloqueado o en mantenimiento.';

suite('congregation access guards', () => {
  const congregationId = `access-${Date.now()}`;
  const uid = (name: string) => `${congregationId}-${name}`;
  const congregation = adminDb.collection('congregations').doc(congregationId);
  const run = (callable: { run: (request: CallableRequest) => unknown }, name: string, data: unknown = {}) =>
    Promise.resolve().then(() =>
      callable.run({ auth: { uid: uid(name), token: {} }, data } as unknown as CallableRequest)
    );
  const seedUser = (name: string, data: Record<string, unknown>) =>
    adminDb.collection('users').doc(uid(name)).set({
      congregationId, isActive: true, role: 'user', displayName: name, email: `${name}@example.com`, ...data,
    });

  beforeAll(async () => {
    await Promise.all([
      seedUser('admin', { role: 'admin' }),
      seedUser('delegate', { role: 'supervisor', permissions: { usuarios: { view: true, edit: true } } }),
      seedUser('member', {}),
      seedUser('system', { role: 'admin', isSystemUser: true }),
      seedUser('platform', { role: 'admin' }),
      adminDb.collection('superAdmins').doc(uid('platform')).set({ isActive: true }),
    ]);
  });

  beforeEach(() => congregation.set({ name: 'c', isActive: true, lifecycleStatus: 'active' }));

  afterAll(() => adminDb.collection('superAdmins').doc(uid('platform')).delete());

  const period = { startDate: '2099-01-01', endDate: '2099-01-02' };
  const window = { congregationId, startDate: '2026-01-01', endDate: '2026-01-31' };

  it.each<[string, Parameters<typeof run>[0], unknown]>([
    ['listUsers', listUsersForCurrentCongregation, {}],
    ['listUsersPage', listUsersPageForCurrentCongregation, {}],
    ['listOrgChartUsers', listOrgChartUsersForCurrentCongregation, {}],
    ['listCleaningGroups', listCleaningGroupsForCurrentUser, {}],
    ['listCleaningGroupMembers', listCleaningGroupMembersPageForCurrentUser, { congregationId, groupId: 'g1' }],
    ['getPlanningHealth', getPlanningHealthByManager, { congregationId }],
    ['getMeetingWorkReview', getMeetingWorkReview, { congregationId, meetingId: 'm1' }],
    ['getMeetingAssignmentSaveStatus', getMeetingAssignmentSaveStatus, {
      congregationId, meetingId: 'm1', requestId: 'A'.repeat(20),
    }],
    ['getHospitalityPlanningAvailability', getHospitalityPlanningAvailability, window],
    ['refreshDashboardSummary', refreshDashboardSummaryForCurrentCongregation, {}],
    ['saveUnavailablePeriod', saveUnavailablePeriod, period],
    ['deleteUnavailablePeriod', deleteUnavailablePeriod, period],
    ['updateUser', updateUserByAdmin, { uid: uid('member'), displayName: 'Otro' }],
    ['publishHospitality', publishHospitalityScheduleByManager, { congregationId, scheduleId: 's1' }],
  ])('%s rejects a paused congregation', async (_name, callable, data) => {
    await congregation.update({ lifecycleStatus: 'paused' });
    await expect(run(callable, 'admin', data)).rejects.toMatchObject({
      code: 'failed-precondition', message: BLOCKED_MESSAGE,
    });
  });

  it('keeps an active or unregistered congregation working', async () => {
    await expect(assertCongregationAccess(congregationId)).resolves.toBeUndefined();
    await expect(assertAdministrativeBillingAccess(congregationId)).resolves.toBeUndefined();
    await expect(assertCongregationAccess(`${congregationId}-missing`)).resolves.toBeUndefined();
    await expect(run(listUsersForCurrentCongregation, 'admin')).resolves.toHaveProperty('users');
  });

  it('rejects every congregation during system maintenance', async () => {
    const maintenance = adminDb.collection('system').doc('maintenance');
    await maintenance.set({ maintenanceMode: true });
    try {
      await expect(assertCongregationAccess(congregationId)).rejects.toMatchObject({ message: BLOCKED_MESSAGE });
    } finally {
      await maintenance.delete();
    }
  });

  it('does not reveal the state of another congregation', async () => {
    const other = adminDb.collection('congregations').doc(`${congregationId}-other`);
    await other.set({ lifecycleStatus: 'blocked' });
    const data = {
      congregationId: other.id,
      meetingData: { title: 'Reunion', type: 'internal', status: 'scheduled', startDate: '2099-01-05T18:00:00Z', endDate: '2099-01-05T19:00:00Z' },
    };
    await expect(run(publishHospitalityScheduleByManager, 'admin', { congregationId: other.id, scheduleId: 's1' }))
      .rejects.toMatchObject({ code: 'permission-denied' });
    await expect(run(createMeetingByManager, 'admin', data)).rejects.toMatchObject({ code: 'permission-denied' });
  });

  describe('protected accounts', () => {
    it.each(['system', 'platform'])('a congregation admin cannot take over the %s account', async (target) => {
      const expected = { code: 'permission-denied', message: 'Esta cuenta esta protegida por el sistema principal.' };
      await expect(run(updateUserPasswordByAdmin, 'admin', { uid: uid(target), newPassword: 'Demo-pass-2026!' }))
        .rejects.toMatchObject(expected);
      await expect(run(updateUserByAdmin, 'admin', { uid: uid(target), role: 'user' })).rejects.toMatchObject(expected);
      await expect(run(disableUserByAdmin, 'admin', { uid: uid(target) })).rejects.toMatchObject(expected);
    });

    it('a system account cannot take over a platform account', async () => {
      await expect(run(disableUserByAdmin, 'system', { uid: uid('platform') }))
        .rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('delegated user editors cannot change passwords', async () => {
      await expect(run(updateUserPasswordByAdmin, 'delegate', { uid: uid('member'), newPassword: 'Demo-pass-2026!' }))
        .rejects.toMatchObject({ code: 'permission-denied', message: 'Solo un administrador puede cambiar contrasenas.' });
    });
  });
});
