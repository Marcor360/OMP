import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

import { isCongregationAccessBlocked, isSystemAccessBlocked } from '../functions/src/shared/congregation-access';

const rules = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');
const HOUR_MS = 60 * 60 * 1000;
const hoursFromNow = (hours: number) => Timestamp.fromMillis(Date.now() + hours * HOUR_MS);

jest.setTimeout(30_000);

let testEnv: RulesTestEnvironment;

const seed = async (path: string, data: Record<string, unknown>) => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), data);
  });
};

const seedCongregation = (data: Record<string, unknown>) =>
  seed('congregations/c1', { name: 'c1', createdAt: hoursFromNow(-24 * 365), ...data });

const readMeeting = () =>
  getDoc(doc(testEnv.authenticatedContext('user1').firestore(), 'congregations/c1/meetings/m1'));

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-omp',
    firestore: { rules, host: '127.0.0.1', port: 9085 },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seed('users/user1', {
    uid: 'user1',
    email: 'user1@example.com',
    role: 'user',
    isActive: true,
    congregationId: 'c1',
  });
  await seed('congregations/c1/meetings/m1', { congregationId: 'c1', title: 'm1', publicationStatus: 'published' });
});

describe('administrative lifecycle', () => {
  it.each(['paused', 'blocked', 'archived'])('keeps a %s congregation blocked after 5 hours', async (lifecycleStatus) => {
    await seedCongregation({ lifecycleStatus, isActive: false, updatedAt: hoursFromNow(-6) });
    await assertFails(readMeeting());
  });

  it('honors lifecycleStatus when isActive was left out of sync', async () => {
    await seedCongregation({ lifecycleStatus: 'blocked', isActive: true, updatedAt: hoursFromNow(-6) });
    await assertFails(readMeeting());
  });

  it('keeps a pause that has not reached pausedUntil', async () => {
    await seedCongregation({
      lifecycleStatus: 'paused',
      isActive: false,
      updatedAt: hoursFromNow(-6),
      pausedUntil: hoursFromNow(1),
    });
    await assertFails(readMeeting());
  });

  it('ends a pause when pausedUntil is reached', async () => {
    await seedCongregation({
      lifecycleStatus: 'paused',
      isActive: false,
      updatedAt: hoursFromNow(-2),
      pausedUntil: hoursFromNow(-1),
    });
    await assertSucceeds(readMeeting());
  });

  it('does not end an administrative block with pausedUntil', async () => {
    await seedCongregation({
      lifecycleStatus: 'blocked',
      isActive: false,
      updatedAt: hoursFromNow(-2),
      pausedUntil: hoursFromNow(-1),
    });
    await assertFails(readMeeting());
  });

  it('allows an active congregation', async () => {
    await seedCongregation({ lifecycleStatus: 'active', isActive: true, updatedAt: hoursFromNow(-6) });
    await assertSucceeds(readMeeting());
  });
});

describe('maintenance', () => {
  it.each([
    ['blocks', -1, true],
    ['stops blocking', -6, false],
  ])('%s a congregation deactivated %i hours ago', async (_label, startedHours, isBlocked) => {
    await seedCongregation({
      lifecycleStatus: 'active',
      isActive: false,
      updatedAt: hoursFromNow(startedHours),
    });
    await (isBlocked ? assertFails(readMeeting()) : assertSucceeds(readMeeting()));
  });

  it.each([
    ['blocks', -1, true],
    ['stops blocking', -6, false],
  ])('%s when system maintenance started %i hours ago', async (_label, startedHours, isBlocked) => {
    await seedCongregation({ lifecycleStatus: 'active', isActive: true });
    await seed('system/maintenance', {
      maintenanceMode: true,
      createdAt: hoursFromNow(-24 * 30),
      startedAt: hoursFromNow(startedHours),
    });
    await (isBlocked ? assertFails(readMeeting()) : assertSucceeds(readMeeting()));
  });
});

describe('paths outside the congregation read guard', () => {
  const userDb = (uid: string) => testEnv.authenticatedContext(uid).firestore();
  const meetingAssignment = () =>
    getDoc(doc(userDb('user1'), 'congregations/c1/meetings/m1/assignments/a1'));
  const notification = (uid: string) => doc(userDb(uid), 'congregations/c1/notifications/n1');
  const markRead = () => updateDoc(notification('user1'), { isRead: true, readAt: serverTimestamp() });

  beforeEach(async () => {
    await seed('users/admin1', {
      uid: 'admin1', email: 'admin1@example.com', role: 'admin', isActive: true, congregationId: 'c1',
    });
    await seed('congregations/c1/meetings/m1/assignments/a1', { congregationId: 'c1', title: 'a1' });
    await seed('congregations/c1/notifications/n1', { congregationId: 'c1', userId: 'user1', isRead: false });
  });

  it('read meeting assignments while the congregation is active', async () => {
    await seedCongregation({ lifecycleStatus: 'active', isActive: true });
    await assertSucceeds(meetingAssignment());
  });

  it('manage notifications while the congregation is active', async () => {
    await seedCongregation({ lifecycleStatus: 'active', isActive: true });
    await assertSucceeds(markRead());
    await assertSucceeds(deleteDoc(notification('admin1')));
  });

  it('are closed while the congregation is blocked', async () => {
    await seedCongregation({ lifecycleStatus: 'blocked' });
    await assertFails(meetingAssignment());
    await assertFails(markRead());
    await assertFails(deleteDoc(notification('admin1')));
  });
});

// Cloud Functions usa el espejo de functions/src/shared/congregation-access.ts:
// las reglas y el espejo deben dar siempre la misma respuesta.
describe('parity with the Cloud Functions guard', () => {
  const past = hoursFromNow(-1);
  const future = hoursFromNow(1);
  const longAgo = hoursFromNow(-6);

  it.each<[string, Record<string, unknown>]>([
    ['no flags', {}],
    ['active and just updated', { lifecycleStatus: 'active', isActive: true, updatedAt: past }],
    ['disabled', { disabled: true, updatedAt: past }],
    ['deactivated', { deactivated: true, updatedAt: past }],
    ['accessDisabled', { accessDisabled: true, updatedAt: past }],
    ['active false', { active: false, updatedAt: past }],
    ['enabled false', { enabled: false, updatedAt: past }],
    ['suspended status', { status: 'suspendida', updatedAt: past }],
    ['unrelated status', { status: 'trial', updatedAt: past }],
    ['unknown lifecycle', { lifecycleStatus: 'other', updatedAt: past }],
    ['null lifecycle', { lifecycleStatus: null, updatedAt: past }],
    ['paused without end', { lifecycleStatus: 'paused', updatedAt: longAgo }],
    ['paused with text end', { lifecycleStatus: 'paused', pausedUntil: '2020-01-01' }],
    ['paused and expired', { lifecycleStatus: 'paused', pausedUntil: past }],
    ['paused with maintenance end', { lifecycleStatus: 'paused', blockedUntil: past }],
    ['blocked with past end', { lifecycleStatus: 'blocked', pausedUntil: past, blockedUntil: past }],
    ['archived long ago', { lifecycleStatus: 'archived', updatedAt: longAgo }],
    ['explicit end reached', { isActive: false, updatedAt: past, reactivateAt: past }],
    ['explicit end pending', { isActive: false, updatedAt: past, reactivateAt: future }],
    ['maintenance limit reached', { isActive: false, disabledAt: longAgo }],
    ['only the old createdAt', { isActive: false }],
    ['text start date ignores createdAt', { isActive: false, updatedAt: '2020-01-01' }],
  ])('congregation: %s', async (_label, data) => {
    const stored = { name: 'c1', createdAt: hoursFromNow(-24 * 365), ...data };
    await seed('congregations/c1', stored);
    await (isCongregationAccessBlocked(stored) ? assertFails(readMeeting()) : assertSucceeds(readMeeting()));
  });

  it.each<[string, Record<string, unknown>]>([
    ['maintenance', 'maintenanceMode'],
    ['congregationAccess', 'disableCongregations'],
    ['platform', 'allCongregationsDisabled'],
  ].flatMap(([id, flag]) => [
    [id, { [flag]: true, startedAt: past }],
    [id, { [flag]: true, startedAt: longAgo }],
    [id, { [flag]: true, startedAt: past, endsAt: past }],
    [id, { enabled: false, startedAt: past }],
    [id, { [flag]: false }],
  ]))('system/%s: %j', async (id, data) => {
    await seedCongregation({ lifecycleStatus: 'active', isActive: true });
    await seed(`system/${id}`, data);
    await (isSystemAccessBlocked(data) ? assertFails(readMeeting()) : assertSucceeds(readMeeting()));
  });
});
