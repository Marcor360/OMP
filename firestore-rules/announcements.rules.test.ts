import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, setDoc, Timestamp, updateDoc } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const rules = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');

jest.setTimeout(30_000);

const announcement = { congregationId: 'c1', title: 'Aviso', body: 'Texto', createdBy: 'admin', createdAt: Timestamp.now() };
const announcementsOf = (uid: string | null, congregationId = 'c1') => collection(
  (uid ? testEnv.authenticatedContext(uid) : testEnv.unauthenticatedContext()).firestore(),
  `congregations/${congregationId}/announcements`
);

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
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const congregation = { name: 'C', isActive: true, active: true, enabled: true, disabled: false, deactivated: false, accessDisabled: false, status: 'active' };
    const user = (uid: string, congregationId: string, role = 'user', isActive = true) =>
      setDoc(doc(db, `users/${uid}`), { uid, role, isActive, congregationId, serviceAssignments: [], serviceAssignmentKeys: [] });
    await Promise.all([
      setDoc(doc(db, 'congregations/c1'), congregation),
      setDoc(doc(db, 'congregations/c2'), congregation),
      user('member', 'c1'), user('admin', 'c1', 'admin'), user('inactive', 'c1', 'user', false), user('foreigner', 'c2', 'admin'),
      setDoc(doc(db, 'congregations/c1/announcements/a1'), announcement),
    ]);
  });
});

describe('announcements access', () => {
  it('lets the whole congregation read them', async () => {
    await assertSucceeds(getDoc(doc(announcementsOf('member'), 'a1')));
    await assertSucceeds(getDocs(query(announcementsOf('member'), orderBy('createdAt', 'desc'), limit(30))));
  });

  it('denies visitors, inactive people and other congregations', async () => {
    for (const uid of [null, 'inactive', 'foreigner']) {
      await assertFails(getDoc(doc(announcementsOf(uid), 'a1')));
      await assertFails(getDocs(announcementsOf(uid)));
    }
  });

  it('denies every client write, even from an administrator', async () => {
    await assertFails(setDoc(doc(announcementsOf('admin'), 'a2'), announcement));
    await assertFails(updateDoc(doc(announcementsOf('admin'), 'a1'), { title: 'Otro' }));
    await assertFails(deleteDoc(doc(announcementsOf('admin'), 'a1')));
  });
});
