import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

jest.setTimeout(30_000);

const authedDb = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const pathOf = (uid: string, docId = 'tours') => `users/${uid}/learning/${docId}`;

const userDoc = (uid: string, role: 'admin' | 'user', isActive = true) => ({
  uid, role, isActive, email: `${uid}@example.com`, congregationId: 'cong-a',
});

const validProgress = () => ({
  schemaVersion: 1,
  invitation: { answer: 'accepted', at: 1, count: 0 },
  known: ['intro'],
  tours: { intro: { run: 0, version: 1, seen: { home: 1 }, lastStep: 'home', updatedAt: 1 } },
  updatedAt: serverTimestamp(),
});

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-omp',
    firestore: { rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8') },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/user-a'), userDoc('user-a', 'user'));
    await setDoc(doc(db, 'users/admin-a'), userDoc('admin-a', 'admin'));
    await setDoc(doc(db, 'users/inactive-a'), userDoc('inactive-a', 'user', false));
    await setDoc(doc(db, pathOf('inactive-a')), validProgress());
  });
});

afterAll(async () => { await testEnv.cleanup(); });

it('lets a person read, create and update their own progress', async () => {
  const ref = doc(authedDb('user-a'), pathOf('user-a'));
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(setDoc(ref, validProgress()));
  await assertSucceeds(setDoc(ref, { ...validProgress(), invitation: null, known: null, tours: {} }));
});

it('keeps progress private, even from an administrator of the same congregation', async () => {
  await assertSucceeds(setDoc(doc(authedDb('user-a'), pathOf('user-a')), validProgress()));
  const ref = doc(authedDb('admin-a'), pathOf('user-a'));
  await assertFails(getDoc(ref));
  await assertFails(setDoc(ref, validProgress()));
  await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), pathOf('user-a'))));
});

it('denies an inactive account', async () => {
  const ref = doc(authedDb('inactive-a'), pathOf('inactive-a'));
  await assertFails(getDoc(ref));
  await assertFails(setDoc(ref, validProgress()));
});

it('denies listing, deleting and other documents', async () => {
  const db = authedDb('user-a');
  await assertSucceeds(setDoc(doc(db, pathOf('user-a')), validProgress()));
  await assertFails(getDocs(collection(db, 'users/user-a/learning')));
  await assertFails(deleteDoc(doc(db, pathOf('user-a'))));
  await assertFails(setDoc(doc(db, pathOf('user-a', 'other')), validProgress()));
});

it.each([
  ['an unknown field', { extra: true }],
  ['another schema', { schemaVersion: 2 }],
  ['an unknown answer', { invitation: { answer: 'maybe', at: 1, count: 0 } }],
  ['too many tours', { tours: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`t${i}`, {}])) }],
  ['tours that are not a map', { tours: [] }],
  ['a client clock', { updatedAt: Timestamp.fromMillis(1) }],
])('rejects %s', async (_, change) => {
  await assertFails(setDoc(doc(authedDb('user-a'), pathOf('user-a')), { ...validProgress(), ...change }));
});
