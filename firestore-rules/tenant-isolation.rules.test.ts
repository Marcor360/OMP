import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

/**
 * Aislamiento entre congregaciones: un administrador y un usuario activos de la
 * congregacion A no pueden leer, listar ni escribir datos de la congregacion B,
 * aunque conozcan los identificadores. Cada ruta se siembra en B y se comprueba
 * primero que el admin de B si puede leerla (control positivo).
 */
let testEnv: RulesTestEnvironment;
const rules = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');
jest.setTimeout(60_000);

const congregation = {
  isActive: true, active: true, enabled: true, disabled: false,
  deactivated: false, accessDisabled: false, status: 'active',
};

const userDoc = (uid: string, role: 'admin' | 'user', congregationId: string) => ({
  uid, email: `${uid}@example.com`, firstName: uid, lastName: 'User', role, isActive: true, congregationId,
  servicePosition: '', serviceDepartment: '', serviceAssignments: [], serviceAssignmentKeys: [],
  protectedFromDeletion: false, isSystemUser: false, isPrimaryAdmin: false, isRootAdmin: false, systemProtected: false,
});

// Subcolecciones con datos operativos o personales de una congregacion.
const TENANT_PATHS = [
  'meetings/m1',
  'assignments/a1',
  'persons/p1',
  'territories/t1',
  'preachingGroups/g1',
  'serviceGroups/sg1',
  'cleaningGroups/cg1',
  'cleaningSchedules/cs1',
  'cleaningSchedules/cs1/items/i1',
  'hospitalitySchedules/hs1',
  'hospitalitySchedules/hs1/items/i1',
  'outgoingTalks/ot1',
  'departments/d1',
  'departmentAssignments/da1',
  'notifications/n1',
  'billingHistory/bh1',
  'changeLogs/cl1',
  'private/billing',
] as const;

const COLLECTIONS = [...new Set(TENANT_PATHS.filter(path => path.split('/').length === 2).map(path => path.split('/')[0]))];

const db = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const tenantDoc = (uid: string, congregationId: string, path: string) =>
  doc(db(uid), `congregations/${congregationId}/${path}`);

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
    const seed = context.firestore();
    await Promise.all([
      setDoc(doc(seed, 'congregations/A'), { name: 'A', ...congregation }),
      setDoc(doc(seed, 'congregations/B'), { name: 'B', ...congregation }),
      setDoc(doc(seed, 'users/adminA'), userDoc('adminA', 'admin', 'A')),
      setDoc(doc(seed, 'users/userA'), userDoc('userA', 'user', 'A')),
      setDoc(doc(seed, 'users/adminB'), userDoc('adminB', 'admin', 'B')),
      setDoc(doc(seed, 'users/userB'), userDoc('userB', 'user', 'B')),
      setDoc(doc(seed, 'events/eB'), { congregationId: 'B', title: 'B event' }),
      setDoc(doc(seed, 'dashboardSummary/B'), { congregationId: 'B', totals: {} }),
      ...TENANT_PATHS.map(path => setDoc(doc(seed, `congregations/B/${path}`), {
        congregationId: 'B', userId: 'userB', userIds: ['userB'], title: 'B data', status: 'published',
      })),
    ]);
  });
});

describe('tenant isolation between congregations', () => {
  it('lets the admin of B read its own congregation (positive control)', async () => {
    await assertSucceeds(getDoc(doc(db('adminB'), 'congregations/B')));
    await assertSucceeds(getDoc(tenantDoc('adminB', 'B', 'meetings/m1')));
  });

  it.each(['adminA', 'userA'])('denies %s reading the congregation document of B', async (uid) => {
    await assertFails(getDoc(doc(db(uid), 'congregations/B')));
  });

  it.each(TENANT_PATHS.flatMap(path => [['adminA', path], ['userA', path]]))(
    'denies %s reading congregations/B/%s',
    async (uid, path) => {
      await assertFails(getDoc(tenantDoc(uid, 'B', path)));
    },
  );

  it.each(COLLECTIONS.flatMap(name => [['adminA', name], ['userA', name]]))(
    'denies %s listing congregations/B/%s',
    async (uid, name) => {
      await assertFails(getDocs(collection(db(uid), `congregations/B/${name}`)));
    },
  );

  it.each(TENANT_PATHS.map(path => [path]))('denies adminA creating, updating or deleting congregations/B/%s', async (path) => {
    await assertFails(setDoc(tenantDoc('adminA', 'B', `${path}-new`), { congregationId: 'A', title: 'forged' }));
    await assertFails(updateDoc(tenantDoc('adminA', 'B', path), { title: 'tampered' }));
    await assertFails(deleteDoc(tenantDoc('adminA', 'B', path)));
  });

  it.each(['persons/p1', 'assignments/a1'])('still lets the admin of B delete its own %s', async (path) => {
    await assertSucceeds(deleteDoc(tenantDoc('adminB', 'B', path)));
  });

  it('keeps contact records of persons away from members without user permissions', async () => {
    await assertFails(getDoc(tenantDoc('userB', 'B', 'persons/p1')));
    await assertSucceeds(getDoc(tenantDoc('adminB', 'B', 'persons/p1')));
  });

  it.each(['userB', 'adminB'])('denies %s forging audit entries', async (uid) => {
    await assertFails(setDoc(tenantDoc(uid, 'B', 'changeLogs/forged'), {
      congregationId: 'B', actorUserId: uid, action: 'delete', entityType: 'user', entityId: 'x', createdAt: Timestamp.now(),
    }));
  });

  it('denies reading and editing user profiles of another congregation', async () => {
    await assertFails(getDoc(doc(db('adminA'), 'users/userB')));
    await assertFails(updateDoc(doc(db('adminA'), 'users/userB'), { role: 'user', isActive: false }));
  });

  it.each(['adminA', 'userA'])('denies %s reading root events and dashboard summary of B', async (uid) => {
    await assertFails(getDoc(doc(db(uid), 'events/eB')));
    await assertFails(getDoc(doc(db(uid), 'dashboardSummary/B')));
  });

  it('denies moving oneself into another congregation', async () => {
    await assertFails(updateDoc(doc(db('adminA'), 'users/adminA'), { congregationId: 'B' }));
    await assertFails(updateDoc(doc(db('userA'), 'users/userA'), { congregationId: 'B' }));
  });
});
