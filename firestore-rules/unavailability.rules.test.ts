import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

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

const absenceDoc = (userId: string) => ({
  congregationId: 'c1',
  userId,
  periods: [{ startDate: '2099-01-03', endDate: '2099-01-05' }],
  lastEndDate: '2099-01-05',
});

const dbFor = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const absencesOf = (uid: string, congregationId = 'c1') => collection(dbFor(uid), `congregations/${congregationId}/unavailability`);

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
      setDoc(doc(db, 'users/other'), userDoc('other', 'c1')),
      setDoc(doc(db, 'users/inactive'), userDoc('inactive', 'c1', 'user', false)),
      setDoc(doc(db, 'users/admin'), userDoc('admin', 'c1', 'admin')),
      setDoc(doc(db, 'users/foreigner'), userDoc('foreigner', 'c2')),
      setDoc(doc(db, 'users/helper'), {
        ...userDoc('helper', 'c1'), servicePosition: 'auxiliar', serviceDepartment: 'acomodadores_microfonos',
        serviceAssignmentKeys: ['auxiliar:acomodadores_microfonos'],
      }),
      setDoc(doc(db, 'users/assigner'), {
        ...userDoc('assigner', 'c1'), permissions: { asignaciones: { create: true, edit: true } },
      }),
      setDoc(doc(db, 'users/speakers'), {
        ...userDoc('speakers', 'c1'), servicePosition: 'encargado', serviceDepartment: 'discursos',
      }),
      setDoc(doc(db, 'users/meetingsHelper'), {
        ...userDoc('meetingsHelper', 'c1'), permissions: { reuniones: { edit: true } },
        serviceAssignmentKeys: ['auxiliar:reuniones'],
      }),
      setDoc(doc(db, 'users/cleaner'), {
        ...userDoc('cleaner', 'c1'), servicePosition: 'encargado', serviceDepartment: 'limpieza',
        serviceAssignmentKeys: ['encargado:limpieza'],
      }),
      ...['member', 'other', 'inactive'].map((uid) => setDoc(doc(db, `congregations/c1/unavailability/${uid}`), absenceDoc(uid))),
    ]);
  });
});

describe('unavailability access', () => {
  it('lets a member read only their own absences, even before registering any', async () => {
    await assertSucceeds(getDoc(doc(absencesOf('member'), 'member')));
    await assertSucceeds(getDoc(doc(absencesOf('cleaner'), 'cleaner')));
    await assertFails(getDoc(doc(absencesOf('member'), 'other')));
    await assertFails(getDocs(absencesOf('member')));
    await assertFails(getDocs(absencesOf('cleaner')));
    await assertFails(getDocs(absencesOf('meetingsHelper')));
  });

  it('lets people who assign read the absences of their congregation', async () => {
    for (const uid of ['admin', 'helper', 'assigner', 'speakers']) {
      await assertSucceeds(getDocs(query(absencesOf(uid), where('lastEndDate', '>=', '2098-01-01'))));
      await assertFails(getDocs(absencesOf(uid, 'c2')));
    }
  });

  it('denies inactive and foreign users, and every client write', async () => {
    await assertFails(getDoc(doc(absencesOf('inactive'), 'inactive')));
    await assertFails(getDoc(doc(absencesOf('foreigner'), 'member')));
    await assertFails(setDoc(doc(absencesOf('member'), 'member'), absenceDoc('member')));
    await assertFails(setDoc(doc(absencesOf('admin'), 'member'), absenceDoc('member')));
    await assertFails(deleteDoc(doc(absencesOf('admin'), 'member')));
  });
});
