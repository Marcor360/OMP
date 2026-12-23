import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const projectId = 'demo-omp';
const rules = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');

jest.setTimeout(30_000);

type SeedUser = {
  uid: string;
  role: 'admin' | 'supervisor' | 'user';
  congregationId: string;
  isActive?: boolean;
  privileges?: Record<string, unknown>;
  servicePosition?: string;
  serviceDepartment?: string;
  serviceAssignments?: Record<string, unknown>[];
  serviceAssignmentKeys?: string[];
};

const userDoc = ({
  uid,
  role,
  congregationId,
  isActive = true,
  privileges,
  servicePosition,
  serviceDepartment,
  serviceAssignments,
  serviceAssignmentKeys,
}: SeedUser) => ({
  ...{
    uid,
    email: `${uid}@example.com`,
    firstName: uid,
    lastName: 'User',
    role,
    isActive,
    congregationId,
    servicePosition: servicePosition ?? '',
    serviceDepartment: serviceDepartment ?? '',
    serviceAssignments: serviceAssignments ?? [],
    serviceAssignmentKeys: serviceAssignmentKeys ?? [],
    protectedFromDeletion: false,
    isSystemUser: false,
    isPrimaryAdmin: false,
    isRootAdmin: false,
    systemProtected: false,
  },
  ...(privileges ? { privileges } : {}),
  ...(servicePosition ? { servicePosition } : {}),
  ...(serviceDepartment ? { serviceDepartment } : {}),
});

const authedDb = (uid: string) => testEnv.authenticatedContext(uid).firestore();

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 9085,
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, 'congregations/c1'), {
        name: 'Congregation 1',
        isActive: true,
        active: true,
        enabled: true,
        disabled: false,
        deactivated: false,
        accessDisabled: false,
        status: 'active',
      }),
      setDoc(doc(db, 'congregations/c2'), {
        name: 'Congregation 2',
        isActive: true,
        active: true,
        enabled: true,
        disabled: false,
        deactivated: false,
        accessDisabled: false,
        status: 'active',
      }),
      setDoc(doc(db, 'congregations/c1/preachingReports/2026-07/submissions/member'), {
        congregationId: 'c1',
        userId: 'member',
        hours: 10,
      }),
      setDoc(doc(db, 'users/elderPreachingDept'), userDoc({
        uid: 'elderPreachingDept',
        role: 'user',
        congregationId: 'c1',
        servicePosition: 'encargado',
        serviceDepartment: 'predicacion',
        privileges: { isElder: true },
      })),
      setDoc(doc(db, 'users/elderTerritoriesKey'), userDoc({
        uid: 'elderTerritoriesKey',
        role: 'user',
        congregationId: 'c1',
        privileges: { isElder: true },
        serviceAssignments: [{ position: 'encargado', department: 'territorios' }],
        serviceAssignmentKeys: ['encargado:territorios'],
      })),
      setDoc(doc(db, 'users/assistantPreachKey'), userDoc({
        uid: 'assistantPreachKey',
        role: 'user',
        congregationId: 'c1',
        serviceAssignments: [{ position: 'auxiliar', department: 'predicacion' }],
        serviceAssignmentKeys: ['auxiliar:predicacion'],
      })),
      setDoc(doc(db, 'users/assistantTerrKey'), userDoc({
        uid: 'assistantTerrKey',
        role: 'user',
        congregationId: 'c1',
        serviceAssignments: [{ position: 'auxiliar', department: 'territorios' }],
        serviceAssignmentKeys: ['auxiliar:territorios'],
      })),
      setDoc(doc(db, 'users/nonElderPreachingManager'), userDoc({
        uid: 'nonElderPreachingManager',
        role: 'user',
        congregationId: 'c1',
        servicePosition: 'encargado',
        serviceDepartment: 'predicacion',
        privileges: { isElder: false },
      })),
      setDoc(doc(db, 'users/member'), userDoc({
        uid: 'member', role: 'user', congregationId: 'c1',
      })),
      setDoc(doc(db, 'users/stranger'), userDoc({
        uid: 'stranger', role: 'user', congregationId: 'c1',
      })),
      setDoc(doc(db, 'users/outsider'), userDoc({
        uid: 'outsider', role: 'admin', congregationId: 'c2',
      })),
      setDoc(doc(db, 'users/supervisor'), userDoc({
        uid: 'supervisor', role: 'supervisor', congregationId: 'c1',
      })),
      setDoc(doc(db, 'users/admin'), userDoc({
        uid: 'admin', role: 'admin', congregationId: 'c1',
      })),
    ]);
  });
});

const submissions = (uid: string) =>
  collection(authedDb(uid), 'congregations/c1/preachingReports/2026-07/submissions');

test('elder preaching manager can list submissions through flat fields', async () => {
  await assertSucceeds(getDocs(submissions('elderPreachingDept')));
});

// P0: el auxiliar de predicacion/territorios ya NO es Manager (antes obtenia el
// mismo acceso que el encargado sin exigirsele isElder). No puede listar los
// informes de servicio de toda la congregacion.
test('preaching assistant cannot list submissions (P0: auxiliar ya no es Manager)', async () => {
  await assertFails(getDocs(submissions('assistantPreachKey')));
});

test('elder territories manager can list submissions through assignment key', async () => {
  await assertSucceeds(getDocs(submissions('elderTerritoriesKey')));
});

test('territories assistant cannot list submissions (P0: auxiliar ya no es Manager)', async () => {
  await assertFails(getDocs(submissions('assistantTerrKey')));
});

test('encargado de predicacion sin isElder no puede listar submissions', async () => {
  await assertFails(getDocs(submissions('nonElderPreachingManager')));
});

test('auxiliar de predicacion puede leer su PROPIA submission', async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), 'congregations/c1/preachingReports/2026-07/submissions/assistantPreachKey'),
      { congregationId: 'c1', userId: 'assistantPreachKey', hours: 5 }
    );
  });

  await assertSucceeds(getDoc(doc(
    authedDb('assistantPreachKey'),
    'congregations/c1/preachingReports/2026-07/submissions/assistantPreachKey'
  )));
});

test('regular member cannot list submissions', async () => {
  await assertFails(getDocs(submissions('member')));
});

test('another regular member cannot list submissions', async () => {
  await assertFails(getDocs(submissions('stranger')));
});

test('the supervisor role alone cannot read reports of other people', async () => {
  await assertFails(getDocs(submissions('supervisor')));
  await assertFails(getDoc(doc(submissions('supervisor'), 'member')));
});

test('an admin of the congregation can list submissions', async () => {
  await assertSucceeds(getDocs(submissions('admin')));
});

test('admin from another congregation cannot list submissions', async () => {
  await assertFails(getDocs(submissions('outsider')));
});

test('member can read their own submission', async () => {
  await assertSucceeds(getDoc(doc(
    authedDb('member'),
    'congregations/c1/preachingReports/2026-07/submissions/member'
  )));
});

test('member cannot read another member submission', async () => {
  await assertFails(getDoc(doc(
    authedDb('stranger'),
    'congregations/c1/preachingReports/2026-07/submissions/member'
  )));
});

describe('guardar el informe propio', () => {
  const REPORT = 'congregations/c1/preachingReports/2026-08/submissions';
  const report = (uid: string, data: Record<string, unknown> = {}) => ({
    userId: uid,
    userName: `${uid} User`,
    congregationId: 'c1',
    congregationName: 'Congregation 1',
    monthId: '2026-08',
    monthName: 'Agosto 2026',
    participated: true,
    bibleStudies: 1,
    returnVisits: 2,
    comments: 'Sin novedad',
    isPioneer: false,
    pioneerType: null,
    hours: null,
    submittedBy: uid,
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...data,
  });
  const save = (uid: string, data?: Record<string, unknown>, owner = uid) =>
    setDoc(doc(authedDb(uid), `${REPORT}/${owner}`), report(owner, data), { merge: true });
  const regular = { isPioneer: true, pioneerType: 'regular', hours: 50 };
  const auxiliary = { isPioneer: true, pioneerType: 'auxiliary', hours: 15 };

  // Perfil con todos los campos: el limite de 1,000 expresiones por solicitud
  // rechazaba el informe de cualquier persona.
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const full = (uid: string, data: Partial<SeedUser>) => setDoc(doc(context.firestore(), `users/${uid}`), {
        ...userDoc({ uid, role: 'user', congregationId: 'c1', ...data }),
        permissions: { usuarios: { view: true }, predicacion: { view: true, territories: { assign: false } } },
        derivedPermissions: { predicacion: { manage: false } },
      });
      await Promise.all([
        full('regular', { privileges: { isElder: true, isRegularPioneer: true, isAuxiliaryPioneer: false } }),
        full('auxiliary', { privileges: { isRegularPioneer: false, isAuxiliaryPioneer: true } }),
        full('inactive', { isActive: false }),
        setDoc(doc(context.firestore(), 'system/maintenance'), { maintenanceMode: false }),
      ]);
    });
  });

  test.each([
    ['member', {}],
    ['supervisor', {}],
    ['admin', {}],
    ['elderPreachingDept', {}],
    ['regular', regular],
    ['auxiliary', auxiliary],
  ])('%s envia su informe y lo corrige', async (uid, data) => {
    await assertSucceeds(save(uid, data));
    await assertSucceeds(save(uid, { ...data, returnVisits: 5 }));
  });

  test('nadie envia ni cambia el informe de otra persona', async () => {
    await assertFails(save('admin', {}, 'member'));
    await assertFails(save('elderPreachingDept', {}, 'member'));
    await assertFails(save('outsider'));
    await assertFails(save('inactive'));
  });

  test('las horas y la condicion de precursor deben coincidir con el perfil', async () => {
    await assertFails(save('member', { hours: 10 }));
    await assertFails(save('member', regular));
    await assertFails(save('regular', { isPioneer: false }));
    await assertFails(save('regular', { ...regular, hours: -1 }));
    await assertFails(save('regular', { ...regular, pioneerType: 'special' }));
  });

  test('rechaza datos invalidos', async () => {
    await assertFails(save('member', { bibleStudies: -1 }));
    await assertFails(save('member', { comments: 'x'.repeat(501) }));
    await assertFails(save('member', { monthId: '2026-09' }));
    await assertFails(save('member', { extra: true }));
  });
});
