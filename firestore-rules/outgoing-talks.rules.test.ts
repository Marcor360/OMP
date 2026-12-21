import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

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

const talkDoc = (speakerUserId: string, congregationId = 'c1') => ({
  congregationId,
  speakerUserId,
  speakerName: speakerUserId,
  destinationCongregationName: 'Vecina',
  talkDate: '2099-01-03',
  talkTime: '10:00',
  weekStartDate: '2098-12-29',
  weekEndDate: '2099-01-04',
  status: 'scheduled',
});

const dbFor = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const talksOf = (uid: string, congregationId = 'c1') => collection(dbFor(uid), `congregations/${congregationId}/outgoingTalks`);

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
      setDoc(doc(db, 'users/speaker'), userDoc('speaker', 'c1')),
      setDoc(doc(db, 'users/other'), userDoc('other', 'c1')),
      setDoc(doc(db, 'users/inactive'), userDoc('inactive', 'c1', 'user', false)),
      setDoc(doc(db, 'users/admin'), userDoc('admin', 'c1', 'admin')),
      setDoc(doc(db, 'users/foreignSpeaker'), userDoc('foreignSpeaker', 'c2')),
      setDoc(doc(db, 'congregations/c1/outgoingTalks/mine'), talkDoc('speaker')),
      setDoc(doc(db, 'congregations/c1/outgoingTalks/theirs'), talkDoc('other')),
      setDoc(doc(db, 'congregations/c1/outgoingTalks/inactive'), talkDoc('inactive')),
      setDoc(doc(db, 'congregations/c1/outgoingTalks/foreign'), talkDoc('foreignSpeaker', 'c1')),
    ]);
  });
});

describe('outgoingTalks read access', () => {
  it('lets a speaker read only his own talks', async () => {
    await assertSucceeds(getDoc(doc(talksOf('speaker'), 'mine')));
    await assertSucceeds(getDocs(query(talksOf('speaker'), where('speakerUserId', '==', 'speaker'))));
    await assertFails(getDoc(doc(talksOf('speaker'), 'theirs')));
    await assertFails(getDocs(talksOf('speaker')));
    await assertFails(getDocs(query(talksOf('speaker'), where('speakerUserId', '==', 'other'))));
  });

  it('denies inactive users and speakers from another congregation', async () => {
    await assertFails(getDoc(doc(talksOf('inactive'), 'inactive')));
    await assertFails(getDoc(doc(talksOf('foreignSpeaker'), 'foreign')));
  });

  it('keeps the full list for outgoing-talk managers and writes closed to clients', async () => {
    await assertSucceeds(getDocs(talksOf('admin')));
    await assertFails(setDoc(doc(talksOf('speaker'), 'mine'), talkDoc('speaker')));
  });
});
