import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

jest.setTimeout(30_000);

// Perfil con todos los campos que escribe el servidor: las reglas tienen un
// limite de 1,000 expresiones y un perfil minimo no lo pone a prueba.
const profile = (data: Record<string, unknown> = {}) => ({
  role: 'user',
  isActive: true,
  congregationId: 'c1',
  servicePosition: null,
  serviceDepartment: null,
  serviceAssignments: [],
  serviceAssignmentKeys: [],
  privileges: { isElder: false, isMinisterialServant: false, isRegularPioneer: false, isAuxiliaryPioneer: false },
  permissions: {
    usuarios: { view: true, create: false, edit: false, delete: false },
    limpieza: { view: true, manage: false },
    predicacion: { view: true, manage: false, territories: { create: false, edit: false, delete: false, assign: false, manage: false } },
  },
  derivedPermissions: {},
  ...data,
});

const withTerritories = (territories: Record<string, boolean>) =>
  profile({ role: 'supervisor', permissions: { predicacion: { territories } } });

const PROFILES: Record<string, Record<string, unknown>> = {
  admin: profile({ role: 'admin' }),
  manager: profile({
    servicePosition: 'encargado',
    serviceDepartment: 'predicacion',
    serviceAssignmentKeys: ['encargado:predicacion'],
    derivedPermissions: { predicacion: { manage: true } },
  }),
  legacyManager: { role: 'user', isActive: true, congregationId: 'c1', servicePosition: 'encargado', serviceDepartment: 'territorios' },
  assigner: withTerritories({ assign: true }),
  creator: withTerritories({ create: true }),
  editor: withTerritories({ edit: true }),
  remover: withTerritories({ delete: true }),
  territoryManager: withTerritories({ manage: true }),
  preachingManagerPermission: profile({ role: 'supervisor', permissions: { predicacion: { manage: true } } }),
  assistant: profile({
    servicePosition: 'auxiliar',
    serviceDepartment: 'predicacion',
    serviceAssignmentKeys: ['auxiliar:predicacion'],
  }),
  cleaningManager: profile({
    servicePosition: 'encargado',
    serviceDepartment: 'limpieza',
    serviceAssignmentKeys: ['encargado:limpieza'],
  }),
  supervisor: profile({ role: 'supervisor' }),
  member: profile(),
  minimalMember: { role: 'user', isActive: true, congregationId: 'c1' },
  inactiveAdmin: profile({ role: 'admin', isActive: false }),
  invalidRole: profile({ role: 'root', serviceAssignmentKeys: ['encargado:predicacion'] }),
  foreignAdmin: profile({ role: 'admin', congregationId: 'c2' }),
};

const ACTIVE_CONGREGATION = {
  name: 'Congregacion 1',
  status: 'active',
  isActive: true,
  billing: { provider: 'stripe', status: 'active', adminRestricted: false },
};

const CREATED_AT = new Date('2026-01-01T00:00:00Z');

const target = (index: number, data: Record<string, unknown> = {}) => ({
  id: index === 0 ? 'congregation' : `group_g${index}`,
  scope: index === 0 ? 'congregation' : 'group',
  groupId: index === 0 ? null : `g${index}`,
  groupName: index === 0 ? null : `Grupo ${index}`,
  territoryIds: ['territory_1', 'territory_2'],
  territoryNumbers: [1, 2],
  notes: null,
  ...data,
});

const targets = (count: number) => Array.from({ length: count }, (_, index) => target(index));

const month = (uid: string, assignments: unknown, data: Record<string, unknown> = {}) => ({
  id: '2027-01',
  congregationId: 'c1',
  monthId: '2027-01',
  assignments,
  createdBy: uid,
  updatedBy: uid,
  createdAt: CREATED_AT,
  updatedAt: serverTimestamp(),
  ...data,
});

const territory = (uid: string, data: Record<string, unknown> = {}) => ({
  congregationId: 'c1',
  number: 1,
  description: 'Centro',
  status: 'active',
  createdBy: uid,
  updatedBy: uid,
  createdAt: CREATED_AT,
  updatedAt: serverTimestamp(),
  ...data,
});

const group = (uid: string, size = 25) => {
  const memberIds = Array.from({ length: size }, (_, index) => `m${index}`);
  return {
    congregationId: 'c1',
    name: 'Grupo 1',
    number: 1,
    captainUserId: 'm0',
    captainName: 'Capitan',
    assistantUserId: size > 1 ? 'm1' : null,
    assistantName: size > 1 ? 'Auxiliar' : null,
    memberIds,
    memberNames: memberIds,
    memberCount: size,
    isActive: true,
    createdBy: uid,
    updatedBy: uid,
    createdAt: CREATED_AT,
    updatedAt: serverTimestamp(),
  };
};

const schedule = (uid: string) => ({
  dayOfWeek: 'monday',
  territories: [{ number: 1, description: 'Centro', enabled: true }],
  active: true,
  createdBy: uid,
  updatedBy: uid,
  createdAt: CREATED_AT,
  updatedAt: serverTimestamp(),
});

const MONTH = 'congregations/c1/monthlyTerritoryAssignments/2027-01';
const TERRITORY = 'congregations/c1/territories/territory_1';
const GROUP = 'congregations/c1/preachingGroups/g1';
const SCHEDULE = 'congregations/c1/territorySchedule/monday';

const ref = (uid: string, path: string) => doc(testEnv.authenticatedContext(uid).firestore(), path);

const seed = (path: string, data: Record<string, unknown>) =>
  testEnv.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), path), data));

const MANAGERS = ['admin', 'manager', 'legacyManager', 'territoryManager'];
const OUTSIDERS = [
  'assistant',
  'cleaningManager',
  'supervisor',
  'member',
  'minimalMember',
  'inactiveAdmin',
  'invalidRole',
  'foreignAdmin',
  'withoutProfile',
];

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-omp',
    firestore: {
      rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8'),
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
      setDoc(doc(db, 'congregations/c1'), ACTIVE_CONGREGATION),
      setDoc(doc(db, 'congregations/c2'), ACTIVE_CONGREGATION),
      ...Object.entries(PROFILES).map(([uid, data]) => setDoc(doc(db, `users/${uid}`), data)),
    ]);
  });
});

describe('programa mensual de territorios', () => {
  const assigners = [...MANAGERS, 'assigner', 'preachingManagerPermission'];

  test.each(assigners)('%s guarda y corrige el mes con ocho destinos', async (uid) => {
    await assertSucceeds(setDoc(ref(uid, MONTH), month(uid, targets(8))));
    await assertSucceeds(setDoc(ref(uid, MONTH), month(uid, targets(7))));
  });

  test.each(['admin', 'manager'])('%s guarda y corrige el maximo de diez destinos', async (uid) => {
    await assertSucceeds(setDoc(ref(uid, MONTH), month(uid, targets(10))));
    await assertSucceeds(setDoc(ref(uid, MONTH), month(uid, targets(10))));
  });

  test('acepta cualquier cantidad hasta diez y ninguna mas', async () => {
    for (let count = 0; count <= 10; count += 1) {
      await assertSucceeds(setDoc(ref('admin', MONTH), month('admin', targets(count))));
    }
    await assertFails(setDoc(ref('admin', MONTH), month('admin', targets(11))));
  });

  test.each([...OUTSIDERS, 'creator', 'editor', 'remover'])('%s no puede asignar', async (uid) => {
    await assertFails(setDoc(ref(uid, MONTH), month(uid, targets(1))));
  });

  test('acepta destinos antiguos sin los campos opcionales', async () => {
    const { groupId: _groupId, groupName: _groupName, notes: _notes, ...bare } = target(0);
    await assertSucceeds(setDoc(ref('admin', MONTH), month('admin', [bare, target(1, { notes: 'x'.repeat(200) })])));
  });

  test.each<[string, unknown]>([
    ['campo desconocido', target(0, { extra: true })],
    ['id vacio', target(0, { id: '' })],
    ['id que no es texto', target(0, { id: 1 })],
    ['alcance desconocido', target(0, { scope: 'groups' })],
    ['grupo que no es texto', target(1, { groupId: 7 })],
    ['nombre que no es texto', target(1, { groupName: 7 })],
    ['ambos campos de grupo numericos', target(1, { groupId: 7, groupName: 7 })],
    ['territorios que no son lista', target(1, { territoryIds: 'ab', territoryNumbers: 'ab' })],
    ['territorios como mapa', target(1, { territoryIds: { a: 1 }, territoryNumbers: { a: 1 } })],
    ['cantidades distintas', target(1, { territoryNumbers: [1] })],
    ['mas de 200 territorios', target(1, { territoryIds: Array(201).fill('t'), territoryNumbers: Array(201).fill(1) })],
    ['nota demasiado larga', target(1, { notes: 'x'.repeat(201) })],
    ['nota que no es texto', target(1, { notes: 5 })],
    ['destino que no es un mapa', 'grupo'],
  ])('rechaza un destino invalido en cualquier posicion: %s', async (_name, invalid) => {
    for (const position of [0, 4, 5, 9]) {
      const list: unknown[] = targets(position === 9 ? 10 : position + 1);
      list[position] = invalid;
      await assertFails(setDoc(ref('admin', MONTH), month('admin', list)));
    }
  });

  test('exige los datos del documento, su autor y su fecha de creacion', async () => {
    const save = (data: Record<string, unknown>) => setDoc(ref('admin', MONTH), month('admin', targets(1), data));
    const { createdAt: _createdAt, ...withoutDate } = month('admin', targets(1));

    await assertFails(setDoc(ref('admin', MONTH), withoutDate));
    await assertFails(save({ assignments: { a: 1 } }));
    await assertFails(save({ createdBy: 'member' }));
    await assertFails(save({ updatedBy: 'member' }));
    await assertFails(save({ congregationId: 'c2' }));
    await assertFails(save({ monthId: '2027-02' }));
    await assertFails(save({ id: 'otro' }));
    await assertFails(save({ extra: true }));

    await assertSucceeds(save({}));
    await assertFails(save({ createdAt: new Date() }));
    await assertFails(setDoc(ref('manager', MONTH), month('manager', targets(1))));
    await assertSucceeds(setDoc(ref('manager', MONTH), month('manager', targets(1), { createdBy: 'admin' })));
  });
});

describe('grupos de predicacion', () => {
  test.each(MANAGERS)('%s crea, edita y da de baja un grupo', async (uid) => {
    await assertSucceeds(setDoc(ref(uid, GROUP), group(uid)));
    await assertSucceeds(updateDoc(ref(uid, GROUP), { number: 2, name: 'Grupo 2', updatedBy: uid, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(ref(uid, GROUP), { isActive: false, updatedBy: uid, updatedAt: serverTimestamp() }));
  });

  test.each([...OUTSIDERS, 'assigner', 'creator', 'editor', 'remover', 'preachingManagerPermission'])(
    '%s no puede crear grupos',
    async (uid) => {
      await assertFails(setDoc(ref(uid, GROUP), group(uid, 1)));
    }
  );
});

describe('catalogo de territorios', () => {
  test.each(MANAGERS)('%s crea, edita y da de baja un territorio', async (uid) => {
    await assertSucceeds(setDoc(ref(uid, TERRITORY), territory(uid)));
    await assertSucceeds(updateDoc(ref(uid, TERRITORY), { description: 'Norte', updatedBy: uid, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(ref(uid, TERRITORY), { status: 'inactive', updatedBy: uid, updatedAt: serverTimestamp() }));
  });

  test.each([
    ['creator', { create: true, edit: false, deactivate: false }],
    ['editor', { create: false, edit: true, deactivate: false }],
    ['remover', { create: false, edit: false, deactivate: true }],
    ['assigner', { create: false, edit: false, deactivate: false }],
  ])('%s solo hace lo que su permiso concede', async (uid, allowed) => {
    const check = (granted: boolean, write: Promise<unknown>) => (granted ? assertSucceeds(write) : assertFails(write));

    await check(allowed.create, setDoc(ref(uid, TERRITORY), territory(uid)));
    await seed(TERRITORY, territory('admin'));
    await check(allowed.edit, updateDoc(ref(uid, TERRITORY), { description: 'Norte', updatedBy: uid }));
    await check(allowed.deactivate, updateDoc(ref(uid, TERRITORY), { status: 'inactive', updatedBy: uid }));
  });

  test('un territorio dado de baja no se reactiva', async () => {
    await seed(TERRITORY, territory('admin', { status: 'inactive' }));
    await assertFails(updateDoc(ref('admin', TERRITORY), { status: 'active', updatedBy: 'admin' }));
  });

  test.each(OUTSIDERS)('%s no puede crear territorios', async (uid) => {
    await assertFails(setDoc(ref(uid, TERRITORY), territory(uid)));
  });
});

describe('programa semanal de territorios', () => {
  test.each(['admin', 'manager', 'assigner'])('%s guarda, corrige y borra un dia', async (uid) => {
    await assertSucceeds(setDoc(ref(uid, SCHEDULE), schedule(uid)));
    await assertSucceeds(updateDoc(ref(uid, SCHEDULE), { active: false, updatedBy: uid }));
    await assertSucceeds(deleteDoc(ref(uid, SCHEDULE)));
  });

  test.each(OUTSIDERS)('%s no puede guardar ni borrar', async (uid) => {
    await assertFails(setDoc(ref(uid, SCHEDULE), schedule(uid)));
    await seed(SCHEDULE, schedule('admin'));
    await assertFails(deleteDoc(ref(uid, SCHEDULE)));
  });
});

describe('bloqueos de la congregacion', () => {
  const saveAll = (uid: string) => [
    () => setDoc(ref(uid, MONTH), month(uid, targets(1))),
    () => setDoc(ref(uid, GROUP), group(uid, 1)),
    () => setDoc(ref(uid, TERRITORY), territory(uid)),
  ];

  test.each<[string, string, Record<string, unknown>]>([
    ['congregacion pausada', 'congregations/c1', { ...ACTIVE_CONGREGATION, lifecycleStatus: 'paused' }],
    ['congregacion suspendida', 'congregations/c1', { ...ACTIVE_CONGREGATION, status: 'suspended' }],
    ['cobro restringido', 'congregations/c1', { ...ACTIVE_CONGREGATION, billing: { provider: 'stripe', status: 'active', adminRestricted: true } }],
    ['cobro cancelado', 'congregations/c1', { ...ACTIVE_CONGREGATION, billing: { provider: 'stripe', status: 'canceled' } }],
    ['gracia vencida', 'congregations/c1', { ...ACTIVE_CONGREGATION, billing: { provider: 'stripe', status: 'past_due', graceUntil: CREATED_AT } }],
    ['mantenimiento', 'system/maintenance', { maintenanceMode: true, updatedAt: serverTimestamp() }],
  ])('%s impide escribir', async (_name, path, data) => {
    await seed(path, data);
    for (const save of saveAll('admin')) await assertFails(save());
  });

  test.each<[string, string, Record<string, unknown>]>([
    ['congregacion exenta aunque su cobro este cancelado', 'congregations/c1', {
      ...ACTIVE_CONGREGATION,
      billing: { provider: 'stripe', status: 'canceled' },
      billingExemption: { exempt: true, expiresAt: null },
    }],
    ['gracia vigente', 'congregations/c1', {
      ...ACTIVE_CONGREGATION,
      billing: { provider: 'stripe', status: 'past_due', graceUntil: new Date('2099-01-01T00:00:00Z') },
    }],
    ['mantenimiento apagado', 'system/maintenance', { maintenanceMode: false }],
  ])('%s permite escribir', async (_name, path, data) => {
    await seed(path, data);
    for (const save of saveAll('manager')) await assertSucceeds(save());
  });
});
