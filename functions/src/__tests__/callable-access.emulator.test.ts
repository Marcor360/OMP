import type { DocumentReference } from 'firebase-admin/firestore';

import { adminDb } from '../config/firebaseAdmin.js';
import * as functionsIndex from '../index.js';

jest.mock('expo-server-sdk', () => ({ Expo: class {} }));

type Callable = { run: (request: never) => unknown; __endpoint: { callableTrigger?: object } };
type Actor = 'inactive' | 'outsider' | 'member';

const callables = new Map(
  Object.entries(functionsIndex as unknown as Record<string, Callable>)
    .filter(([, callable]) => callable.__endpoint?.callableTrigger)
);

const HOME = `access-home-${Date.now()}`;
const OTHER = `access-other-${Date.now()}`;
const uidOf = (name: string) => `${HOME}-${name}`;
const TARGET = uidOf('target');

const inHome = { congregationId: HOME };
const meeting = { ...inHome, meetingId: 'm1' };
const meetingData = {
  title: 'Reunion', type: 'internal', status: 'scheduled',
  startDate: '2099-01-05T18:00:00Z', endDate: '2099-01-05T19:00:00Z',
};
const assignmentData = { title: 'Parte', assignedToUid: TARGET, status: 'pending', priority: 'medium', dueDate: '2099-01-05' };
const talk = {
  ...inHome, outgoingTalkId: 't1', speakerUserId: TARGET, destinationCongregationName: 'Destino',
  talkDate: '2099-01-10', talkTime: '10:00',
};
const event = {
  ...inHome, eventId: 'e1', title: 'Evento', description: 'Detalle', startDate: '2099-01-05T18:00:00Z',
  endDate: '2099-01-05T19:00:00Z', type: 'other', visibility: 'all',
};
const schedule = { ...inHome, scheduleId: 's1', title: 'Lista', startDate: '2099-01-01', endDate: '2099-01-31' };
const period = { startDate: '2099-01-01', endDate: '2099-01-02' };
const person = {
  ...inHome, uid: TARGET, email: 'nuevo@example.invalid', password: 'Sintetica-2026!', newPassword: 'Sintetica-2026!',
  firstName: 'Nombre', lastName: 'Apellido', displayName: 'Nombre Apellido', role: 'admin', isActive: true,
};
const importRows = {
  entries: [{
    line: 2, uid: TARGET,
    row: {
      status: 'delete', firstName: 'Nombre', middleName: '', lastName: 'Apellido', secondLastName: '', phone: '', gender: '',
      role: 'user', appointment: 'none', pioneer: 'none', functions: [], monthlyLimit: null, once: false,
      participation: [], outgoingTalksLimit: 31, meetingPartsLimit: 31, meetingParts: [],
    },
  }],
  confirmDeletes: true,
};

/** Funciones que exigen un permiso de la congregación, con datos suficientes para llegar a esa comprobación. */
const RESTRICTED: Record<string, object> = {
  createUserByAdmin: person,
  updateUserByAdmin: person,
  updateUserPasswordByAdmin: person,
  disableUserByAdmin: person,
  deleteUserByAdmin: person,
  getUserImportTemplateByAdmin: inHome,
  previewUserImportByAdmin: importRows,
  applyUserImportByAdmin: importRows,
  listUsersForCurrentCongregation: inHome,
  listUsersPageForCurrentCongregation: inHome,
  setMeetingPublicationStatus: { ...meeting, status: 'published', publicationStatus: 'published' },
  createMeetingByManager: { ...inHome, meetingData },
  updateMeetingByManager: { ...meeting, meetingData },
  deleteMeetingByManager: meeting,
  syncMeetingCleaningAssignmentsByManager: meeting,
  retryMeetingCleaningSync: meeting,
  createMeetingAssignmentByManager: { ...meeting, assignmentData },
  getMeetingAssignmentSaveStatus: { ...meeting, requestId: 'A'.repeat(20) },
  getMeetingWorkReview: meeting,
  updateMeetingAssignmentByManager: { ...meeting, assignmentId: 'a1', assignmentData },
  deleteMeetingAssignmentByManager: { ...meeting, assignmentId: 'a1' },
  getPlanningHealthByManager: inHome,
  createOutgoingTalkByManager: talk,
  updateOutgoingTalkByManager: talk,
  cancelOutgoingTalkByManager: talk,
  completeOutgoingTalkByManager: talk,
  createEventByManager: event,
  listEventPlanningPeople: inHome,
  updateEventByManager: event,
  deleteEventByManager: event,
  sendAnnouncementByManager: { ...inHome, title: 'Anuncio', body: 'Texto', requestId: '00000000-0000-4000-8000-000000000000' },
  deleteAnnouncementByManager: { ...inHome, announcementId: 'n1' },
  refreshDashboardSummaryForCurrentCongregation: inHome,
  addCleaningGroupMembersByManager: { ...inHome, groupId: 'g1', userIds: [TARGET] },
  createCleaningGroupByManager: { ...inHome, name: 'Grupo', description: '', groupType: 'standard' },
  deactivateCleaningGroupByManager: { ...inHome, groupId: 'g1' },
  deleteCleaningGroupByManager: { ...inHome, groupId: 'g1' },
  listCleaningAssignableUsersPageByManager: { ...inHome, groupId: 'g1' },
  removeCleaningGroupMemberByManager: { ...inHome, groupId: 'g1', userId: TARGET },
  updateCleaningGroupByManager: { ...inHome, groupId: 'g1', name: 'Otro' },
  getHospitalityPlanningAvailability: { ...inHome, startDate: '2099-01-01', endDate: '2099-01-31' },
  archiveHospitalityScheduleByManager: schedule,
  assignHospitalityAssignmentByManager: {
    ...schedule, meetingId: 'm1', meetingDate: '2099-01-05', meetingType: 'midweek', roleKey: 'microphoneOne', newUserId: TARGET,
  },
  ensurePlanningMeetingsByManager: { ...inHome, dates: ['2099-01-05'] },
  publishCleaningScheduleByManager: schedule,
  publishHospitalityScheduleByManager: schedule,
  saveHospitalityScheduleDraftByManager: { ...schedule, items: [] },
  substituteHospitalityAssignmentByManager: { ...schedule, itemId: 'i1', assignmentKey: 'microphone1', newUserId: TARGET, reason: 'x' },
  createStripeCheckoutSession: { ...inHome, planKey: 'omp_80' },
  createStripePortalSession: inHome,
  getStripeBillingUsage: inHome,
  setBillingExemptionByRootAdmin: { ...inHome, exempt: true, reason: 'x' },
  regenerateOrgChart: inHome,
  saveServiceGroupByAdmin: {
    ...inHome, id: 'sg1', name: 'Grupo', superintendentId: TARGET, assistantId: uidOf('member'), memberIds: [TARGET], isActive: true,
  },
};

/** Funciones que cualquier cuenta activa usa con sus propios datos. */
const PERSONAL: Record<string, object> = {
  beginPasskeyRegistration: {},
  finishPasskeyRegistration: {},
  listPasskeys: {},
  deletePasskey: { id: 'a'.repeat(64) },
  bindPushInstallation: {
    ...inHome, uid: uidOf('inactive'), token: 'ExpoPushToken[synthetic-access]',
    key: '00000000-0000-4000-8000-000000000000', platform: 'android',
  },
  saveUnavailablePeriod: period,
  deleteUnavailablePeriod: period,
  listOrgChartUsersForCurrentCongregation: inHome,
  listCleaningGroupsForCurrentUser: inHome,
  listCleaningGroupMembersPageForCurrentUser: { ...inHome, groupId: 'g1' },
};

/** Funciones previas al inicio de sesión o posteriores al cierre: autorizan con su propia credencial. */
const PUBLIC = ['beginPasskeyLogin', 'finishPasskeyLogin', 'revokePushInstallation'];

const suite = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

suite('callable authorization', () => {
  const call = async (name: string, data: object, actor?: Actor) => {
    const uid = actor && uidOf(actor);
    return callables.get(name)!.run({
      data: { ...data, ...('issuedAt' in data ? {} : { issuedAt: Date.now() }) },
      ...(uid ? { auth: { uid, token: { uid, auth_time: Math.floor(Date.now() / 1000) } } } : {}),
    } as never);
  };
  const codeOf = async (attempt: Promise<unknown>) =>
    attempt.then(() => 'allowed', (error: { code?: string; message: string }) => error.code ?? error.message);

  const snapshotTree = async (ref: DocumentReference): Promise<Record<string, unknown>> => {
    const tree: Record<string, unknown> = { [ref.path]: (await ref.get()).data() };
    for (const collection of await ref.listCollections()) {
      for (const child of await collection.listDocuments()) Object.assign(tree, await snapshotTree(child));
    }
    return tree;
  };
  const homeState = async () => JSON.stringify([
    await snapshotTree(adminDb.doc(`congregations/${HOME}`)),
    (await adminDb.collection('users').where('congregationId', '==', HOME).orderBy('__name__').get()).docs.map((user) => user.data()),
    (await adminDb.collection('events').where('congregationId', '==', HOME).get()).docs.map((doc) => doc.data()),
  ]);

  const seedUser = (name: string, congregationId: string, data: object) => adminDb.doc(`users/${uidOf(name)}`).set({
    uid: uidOf(name), congregationId, isActive: true, status: 'active', role: 'user', permissions: {},
    displayName: name, email: `${name}@example.invalid`, phone: '5550000000', ...data,
  });

  beforeAll(async () => {
    await Promise.all([
      seedUser('inactive', HOME, { role: 'admin', isPrimaryAdmin: true, isActive: false, status: 'inactive' }),
      seedUser('outsider', OTHER, { role: 'admin', isPrimaryAdmin: true }),
      seedUser('member', HOME, {}),
      seedUser('target', HOME, {}),
      ...[HOME, OTHER].map((id) => adminDb.doc(`congregations/${id}`).set({ name: id, isActive: true, lifecycleStatus: 'active' })),
      adminDb.doc(`congregations/${HOME}/meetings/m1`).set({ ...meetingData, ...inHome }),
      adminDb.doc(`congregations/${HOME}/meetings/m1/assignments/a1`).set({ ...assignmentData, ...meeting }),
      adminDb.doc(`congregations/${HOME}/cleaningGroups/g1`).set({ ...inHome, name: 'Grupo', isActive: true, memberIds: [TARGET] }),
      adminDb.doc(`congregations/${HOME}/announcements/n1`).set({ ...inHome, title: 'Anuncio', body: 'Texto' }),
      adminDb.doc(`congregations/${HOME}/outgoingTalks/t1`).set({ ...talk, status: 'scheduled' }),
      adminDb.doc(`congregations/${HOME}/hospitalitySchedules/s1`).set({ ...schedule, status: 'draft' }),
      adminDb.doc(`congregations/${HOME}/cleaningSchedules/s1`).set({ ...schedule, status: 'draft' }),
      adminDb.doc(`events/e1-${HOME}`).set(event),
      adminDb.doc(`congregations/${HOME}/events/e1`).set(event),
    ]);
  }, 30_000);

  afterAll(async () => {
    await Promise.all([
      ...['inactive', 'outsider', 'member', 'target'].map((name) => adminDb.recursiveDelete(adminDb.doc(`users/${uidOf(name)}`))),
      ...[HOME, OTHER].map((id) => adminDb.recursiveDelete(adminDb.doc(`congregations/${id}`))),
      adminDb.doc(`events/e1-${HOME}`).delete(),
    ]);
  }, 30_000);

  const PAYLOADS = { ...RESTRICTED, ...PERSONAL };
  /** Trabajan solo con la congregación del perfil: responden a otra congregación, pero nunca con datos de esta. */
  const OWN_CONGREGATION_ONLY = [
    'getUserImportTemplateByAdmin', 'previewUserImportByAdmin', 'applyUserImportByAdmin',
    'listUsersForCurrentCongregation', 'listUsersPageForCurrentCongregation',
    'refreshDashboardSummaryForCurrentCongregation', 'setBillingExemptionByRootAdmin', 'regenerateOrgChart',
    'sendAnnouncementByManager', 'deleteAnnouncementByManager',
  ];

  it('covers every callable that is deployed', () => {
    expect([...Object.keys(PAYLOADS), ...PUBLIC].sort()).toEqual([...callables.keys()].sort());
  });

  it.each(Object.entries(PAYLOADS))('%s requires an active account', async (name, data) => {
    expect(['unauthenticated', 'permission-denied']).toContain(await codeOf(call(name, data)));
    expect(await codeOf(call(name, data, 'inactive'))).toBe('permission-denied');
  });

  it.each(Object.entries(RESTRICTED))('%s rejects a member without permissions', async (name, data) => {
    expect(await codeOf(call(name, data, 'member'))).toBe('permission-denied');
  });

  it.each(Object.entries(RESTRICTED).filter(([name]) => !OWN_CONGREGATION_ONLY.includes(name)))(
    '%s rejects the administrator of another congregation', async (name, data) => {
      expect(await codeOf(call(name, data, 'outsider'))).toBe('permission-denied');
    }
  );

  it('keeps another administrator away from this congregation when the request names it', async () => {
    const before = await homeState();
    for (const name of [...OWN_CONGREGATION_ONLY, 'listOrgChartUsersForCurrentCongregation', 'listCleaningGroupsForCurrentUser']) {
      const answer = JSON.stringify(await call(name, PAYLOADS[name as keyof typeof PAYLOADS], 'outsider'));
      expect(answer).not.toContain('target@example.invalid');
      expect(answer).not.toContain('5550000000');
      expect(answer).not.toContain(HOME + '"');
    }
    expect(await homeState()).toBe(before);
  }, 30_000);

  it('hides emails and phones of other people from a member', async () => {
    for (const name of ['listOrgChartUsersForCurrentCongregation', 'listCleaningGroupMembersPageForCurrentUser']) {
      const answer = JSON.stringify(await call(name, PERSONAL[name], 'member'));
      expect(answer).toContain(TARGET);
      expect(answer).not.toContain('target@example.invalid');
      expect(answer).not.toContain('5550000000');
    }
  });
});
