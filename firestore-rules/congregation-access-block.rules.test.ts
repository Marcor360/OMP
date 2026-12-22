import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, doc, getDoc, setDoc } from 'firebase/firestore';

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
  await seed('congregations/c1/meetings/m1', { congregationId: 'c1', title: 'm1' });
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
