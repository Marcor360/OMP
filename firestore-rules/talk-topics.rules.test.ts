import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const rules = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');

jest.setTimeout(30_000);

const userDoc = (uid: string, congregationId: string, role: 'admin' | 'user' = 'user', isActive = true) => ({
  uid,
  email: `${uid}@example.com`,
  firstName: uid,
  lastName: 'User',
  role,
  isActive,
  congregationId,
  servicePosition: '',
  serviceDepartment: '',
  serviceAssignments: [],
  serviceAssignmentKeys: [],
});

const catalog = { congregationId: 'c1', topics: [{ id: 't1', number: 1, title: 'Primero' }] };

const dbFor = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const catalogOf = (uid: string, congregationId = 'c1') => doc(dbFor(uid), `congregations/${congregationId}/talkTopics/catalog`);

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
    await Promise.all([
      setDoc(doc(db, 'congregations/c1'), congregation),
      setDoc(doc(db, 'congregations/c2'), congregation),
      setDoc(doc(db, 'users/member'), userDoc('member', 'c1')),
      setDoc(doc(db, 'users/inactive'), userDoc('inactive', 'c1', 'user', false)),
      setDoc(doc(db, 'users/admin'), userDoc('admin', 'c1', 'admin')),
      setDoc(doc(db, 'users/foreigner'), userDoc('foreigner', 'c2')),
      setDoc(doc(db, 'congregations/c1/talkTopics/catalog'), catalog),
    ]);
  });
});

describe('talk topics access', () => {
  it('lets active members read the topics of their own congregation only', async () => {
    await assertSucceeds(getDoc(catalogOf('member')));
    await assertSucceeds(getDoc(catalogOf('admin')));
    await assertSucceeds(getDoc(catalogOf('foreigner', 'c2')));
    await assertFails(getDoc(catalogOf('foreigner')));
    await assertFails(getDoc(catalogOf('inactive')));
    await assertFails(getDocs(collection(dbFor('member'), 'congregations/c1/talkTopics')));
  });

  it('closes every client write, even for administrators', async () => {
    for (const uid of ['member', 'admin']) {
      await assertFails(setDoc(catalogOf(uid), catalog));
      await assertFails(deleteDoc(catalogOf(uid)));
    }
  });
});
