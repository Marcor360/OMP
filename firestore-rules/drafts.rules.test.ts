import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  type Firestore,
  Timestamp,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

jest.setTimeout(30_000);

const START = Timestamp.fromDate(new Date('2026-12-01T06:00:00Z'));
const END = Timestamp.fromDate(new Date('2027-01-01T05:59:59Z'));
const MEETING_DATE = Timestamp.fromDate(new Date('2026-12-12T06:00:00Z'));

const activeCongregation = {
  name: 'Congregación', isActive: true, active: true, enabled: true, disabled: false,
  deactivated: false, accessDisabled: false, status: 'active', lifecycleStatus: 'active',
  accessControl: { blocked: false }, billing: { enabled: true, status: 'active', adminRestricted: false },
};
const openSystem = { enabled: true, isActive: true, maintenanceMode: false, systemMaintenance: false };

/** Perfil con todos los permisos escritos: es el caso que más expresiones gasta de las 1,000 por petición. */
const noPermissions = Object.fromEntries([
  'usuarios', 'reuniones', 'asignaciones', 'limpieza', 'acomodadores_microfonos', 'hospitalidad', 'discursos', 'predicacion',
].map((department) => [department, { view: true, create: false, edit: false, delete: false, manage: false }]));

type Profile = Record<string, unknown>;

const assignment = (position: string, department: string): Profile => ({
  serviceAssignments: [{ position, department }],
  serviceAssignmentKeys: [`${position}:${department}`],
});

const PROFILES: Record<string, Profile> = {
  member: { cleaningGroupId: 'g1' },
  other: { cleaningGroupId: 'g2' },
  supervisor: { role: 'supervisor' },
  admin: { role: 'admin' },
  secretary: assignment('secretario', ''),
  meetings: { permissions: { reuniones: { create: true, edit: true } } },
  assignments: { derivedPermissions: { asignaciones: { create: true, edit: true } } },
  ushersHead: assignment('encargado', 'acomodadores_microfonos'),
  ushersAssistant: assignment('auxiliar', 'acomodadores_microfonos'),
  cleaningHead: assignment('encargado', 'limpieza'),
  talksHead: assignment('encargado', 'discursos'),
  foreignAdmin: { role: 'admin', congregationId: 'c2' },
};

const MEETING_READERS = [
  'admin', 'secretary', 'meetings', 'assignments', 'ushersHead', 'ushersAssistant', 'cleaningHead', 'talksHead',
];
const MEMBERS = ['member', 'other', 'supervisor'];

const db = (uid: string): Firestore =>
  testEnv.authenticatedContext(uid).firestore() as unknown as Firestore;

const publishedMeetings = (uid: string) => query(
  collection(db(uid), 'congregations/c1/meetings'),
  where('publicationStatus', '==', 'published'),
  where('meetingDate', '>=', START),
  where('meetingDate', '<=', END),
  orderBy('meetingDate', 'asc'),
  limit(60),
);

const ownAssignments = (uid: string, field: string, value: string) => query(
  collectionGroup(db(uid), 'assignments'),
  where('congregationId', '==', 'c1'),
  where(field, '==', value),
  where('dueDate', '>=', START),
  where('dueDate', '<=', END),
);

const schedules = (uid: string, name: string, statuses: string[]) => query(
  collection(db(uid), `congregations/c1/${name}`),
  statuses.length === 1 ? where('status', '==', statuses[0]) : where('status', 'in', statuses),
);

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-omp',
    firestore: {
      rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 9085,
    },
  });
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const seed = context.firestore() as unknown as Firestore;
    const put = (path: string, data: Record<string, unknown>) => setDoc(doc(seed, path), data);
    const task = (meetingId: string, data: Record<string, unknown>) => ({
      congregationId: 'c1', meetingId, title: 'Tarea', status: 'pending', dueDate: MEETING_DATE, ...data,
    });

    await Promise.all([
      put('congregations/c1', activeCongregation),
      put('congregations/c2', activeCongregation),
      ...['maintenance', 'congregationAccess', 'platform'].map((id) => put(`system/${id}`, openSystem)),
      ...Object.entries(PROFILES).map(([uid, profile]) => put(`users/${uid}`, {
        uid, email: `${uid}@example.invalid`, role: 'user', isActive: true, congregationId: 'c1',
        servicePosition: '', serviceDepartment: '', serviceAssignments: [], serviceAssignmentKeys: [],
        permissions: noPermissions, derivedPermissions: noPermissions,
        ...profile,
      })),
      ...['draft', 'awaiting_assignments', 'published'].flatMap((publicationStatus) => [
        put(`congregations/c1/meetings/${publicationStatus}`, {
          congregationId: 'c1', title: publicationStatus, publicationStatus, meetingDate: MEETING_DATE,
        }),
        put(`congregations/c1/meetings/${publicationStatus}/assignments/task`,
          task(publicationStatus, { assignedToUid: 'member' })),
        put(`congregations/c1/meetings/${publicationStatus}/assignments/cleaning-g1`,
          task(publicationStatus, { cleaningGroupId: 'g1' })),
      ]),
      ...['hospitalitySchedules', 'cleaningSchedules'].flatMap((name) =>
        ['draft', 'published', 'archived'].flatMap((status) => [
          put(`congregations/c1/${name}/${status}`, { congregationId: 'c1', status }),
          put(`congregations/c1/${name}/${status}/items/i1`, { congregationId: 'c1', status: 'scheduled' }),
        ])),
    ]);
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe('borradores de reuniones', () => {
  it.each(MEMBERS)('%s lee las publicadas y ninguna sin publicar', async (uid) => {
    await assertSucceeds(getDoc(doc(db(uid), 'congregations/c1/meetings/published')));
    expect((await assertSucceeds(getDocs(publishedMeetings(uid)))).size).toBe(1);

    await assertFails(getDoc(doc(db(uid), 'congregations/c1/meetings/draft')));
    await assertFails(getDoc(doc(db(uid), 'congregations/c1/meetings/awaiting_assignments')));
    await assertFails(getDocs(collection(db(uid), 'congregations/c1/meetings')));
  });

  it.each(MEETING_READERS)('%s planifica y lee todas', async (uid) => {
    expect((await assertSucceeds(getDocs(collection(db(uid), 'congregations/c1/meetings')))).size).toBe(3);
    await assertSucceeds(getDoc(doc(db(uid), 'congregations/c1/meetings/draft')));
    await assertSucceeds(getDocs(collection(db(uid), 'congregations/c1/meetings/draft/assignments')));
  });

  it('nadie de otra congregación las lee', async () => {
    await assertFails(getDocs(publishedMeetings('foreignAdmin')));
    await assertFails(getDoc(doc(db('foreignAdmin'), 'congregations/c1/meetings/draft')));
  });
});

describe('asignaciones de una reunión sin publicar', () => {
  const task = (uid: string, meetingId: string, id = 'task') =>
    getDoc(doc(db(uid), `congregations/c1/meetings/${meetingId}/assignments/${id}`));

  it('las lee quien las tiene, porque ya recibió el aviso', async () => {
    await assertSucceeds(task('member', 'awaiting_assignments'));
    await assertSucceeds(task('member', 'awaiting_assignments', 'cleaning-g1'));
    expect((await assertSucceeds(getDocs(ownAssignments('member', 'assignedToUid', 'member')))).size).toBe(3);
    expect((await assertSucceeds(getDocs(ownAssignments('member', 'cleaningGroupId', 'g1')))).size).toBe(3);
  });

  it('las ajenas no se leen ni se listan', async () => {
    await assertFails(task('other', 'awaiting_assignments'));
    await assertFails(task('other', 'awaiting_assignments', 'cleaning-g1'));
    await assertFails(getDocs(collection(db('other'), 'congregations/c1/meetings/draft/assignments')));
    await assertFails(getDocs(ownAssignments('other', 'assignedToUid', 'member')));
    await assertFails(getDocs(ownAssignments('other', 'cleaningGroupId', 'g1')));
    await assertFails(getDocs(ownAssignments('foreignAdmin', 'assignedToUid', 'member')));
  });

  it('las de una reunión publicada las lee toda la congregación', async () => {
    await assertSucceeds(task('other', 'published'));
    await assertSucceeds(getDocs(collection(db('other'), 'congregations/c1/meetings/published/assignments')));
  });
});

describe.each([
  ['hospitalitySchedules', ['admin', 'ushersHead', 'ushersAssistant'], ['cleaningHead']],
  ['cleaningSchedules', ['admin', 'cleaningHead'], ['ushersAssistant']],
])('listas %s', (name, editors, otherManagers) => {
  const items = (uid: string, status: string) =>
    getDocs(collection(db(uid), `congregations/c1/${name}/${status}/items`));

  it.each([...MEMBERS, ...otherManagers])('%s lee solo las publicadas', async (uid) => {
    await assertSucceeds(getDocs(schedules(uid, name, ['published'])));
    await assertSucceeds(items(uid, 'published'));

    await assertFails(getDocs(schedules(uid, name, ['draft', 'published'])));
    await assertFails(getDoc(doc(db(uid), `congregations/c1/${name}/draft`)));
    await assertFails(items(uid, 'draft'));
    await assertFails(items(uid, 'archived'));
  });

  it.each(editors)('%s trabaja también los borradores', async (uid) => {
    expect((await assertSucceeds(getDocs(schedules(uid, name, ['draft', 'published'])))).size).toBe(2);
    await assertSucceeds(items(uid, 'draft'));
  });
});
