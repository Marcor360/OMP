import { randomUUID } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { createOutgoingTalkByManager } from '../outgoing-talks.js';
import {
  assignHospitalityAssignmentByManager,
  getHospitalityPlanningAvailability,
  publishHospitalityScheduleByManager,
  saveHospitalityScheduleDraftByManager,
  substituteHospitalityAssignmentByManager,
} from '../planning-schedules.js';
import { formatDateKey } from '../planning-schedules/date-utils.js';
import { deleteUnavailablePeriod, saveUnavailablePeriod } from '../unavailability.js';
import { deleteAuthUserOnProfileDelete } from '../users-sync.js';

jest.mock('firebase-admin/auth', () => ({ getAuth: () => ({ deleteUser: jest.fn() }) }));

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

const invoke = (callable: unknown, uid: string, data: Record<string, unknown>) =>
  (callable as { run: (request: unknown) => Promise<unknown> }).run({ data, auth: { uid, token: { uid } } });

const daysFromNow = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
};

describeEmulator('unavailable dates', () => {
  const db = getFirestore();
  const congregationId = `unavailability-${randomUUID()}`;
  const congregation = db.collection('congregations').doc(congregationId);
  const id = (name: string) => `${congregationId}-${name}`;
  const saturdayOffset = ((6 - new Date().getDay() + 7) % 7 || 7) + 7;
  const saturday = daysFromNow(saturdayOffset);
  const absence = { startDate: daysFromNow(saturdayOffset - 1), endDate: daysFromNow(saturdayOffset + 1) };
  const absences = congregation.collection('unavailability');
  const users = {
    admin: { role: 'admin' },
    helper: { role: 'user', serviceAssignments: [{ position: 'auxiliar', department: 'acomodadores_microfonos' }] },
    cleaner: { role: 'supervisor', serviceAssignments: [{ position: 'encargado', department: 'limpieza' }] },
    away: { role: 'user', isElder: true },
    free: { role: 'user', isElder: true },
    foreign: { role: 'user', isElder: true, congregationId: id('other') },
  };
  const draft = (userId: string, extra: Record<string, unknown> = {}) => invoke(saveHospitalityScheduleDraftByManager, id('admin'), {
    congregationId, title: 'Lista', startDate: saturday, endDate: saturday, optionalRoles: {},
    items: [
      { meetingId: 'weekend', meetingDate: saturday, meetingType: 'weekend', roleKey: 'microphoneOne', userId },
    ], ...extra,
  }) as Promise<{ scheduleId: string; droppedItems: { reason: string }[] }>;

  beforeAll(() => Promise.all(Object.entries(users).map(([name, data]) =>
    db.collection('users').doc(id(name)).set({ congregationId, isActive: true, displayName: name, ...data }))));

  beforeEach(() => Promise.all([
    congregation.set({ isActive: true, status: 'active' }),
    congregation.collection('meetings').doc('weekend').set({
      type: 'weekend', meetingCategory: 'weekend', status: 'scheduled', sections: [], assignedUserIds: [],
      meetingDate: Timestamp.fromDate(new Date(`${saturday}T00:00:00Z`)),
      startDate: Timestamp.fromDate(new Date(`${saturday}T00:00:00Z`)),
    }),
  ]));

  afterEach(() => db.recursiveDelete(congregation));
  afterAll(() => Promise.all(Object.keys(users).map(name => db.collection('users').doc(id(name)).delete())));

  it('lets anyone save and delete their own periods, dropping the finished ones', async () => {
    await absences.doc(id('away')).set({ periods: [{ startDate: '2020-01-01', endDate: '2020-01-02' }] });
    await expect(invoke(saveUnavailablePeriod, id('away'), absence)).resolves.toEqual({ periods: [absence], assignedDates: [] });
    expect((await absences.doc(id('away')).get()).data()).toMatchObject({
      congregationId, userId: id('away'), periods: [absence], lastEndDate: absence.endDate, updatedBy: id('away'),
    });
    await expect(invoke(deleteUnavailablePeriod, id('away'), absence)).resolves.toEqual({ periods: [] });
    expect((await absences.doc(id('away')).get()).exists).toBe(false);
  });

  it('only lets people who assign manage others, inside their congregation', async () => {
    const forAway = { ...absence, userId: id('away') };
    await expect(invoke(saveUnavailablePeriod, id('free'), forAway)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(invoke(saveUnavailablePeriod, id('cleaner'), forAway)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(invoke(deleteUnavailablePeriod, id('free'), forAway)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(invoke(saveUnavailablePeriod, id('admin'), { ...absence, userId: id('foreign') }))
      .rejects.toMatchObject({ code: 'permission-denied' });
    await expect(invoke(saveUnavailablePeriod, id('helper'), forAway)).resolves.toMatchObject({ periods: [absence] });
  });

  it('rejects invalid, finished and distant periods', async () => {
    for (const period of [
      { startDate: '2027-02-30', endDate: '2027-03-01' },
      { startDate: absence.endDate, endDate: absence.startDate },
      { startDate: '2020-01-01', endDate: '2020-01-02' },
      { startDate: absence.startDate, endDate: '2999-01-01' },
    ]) {
      await expect(invoke(saveUnavailablePeriod, id('away'), period)).rejects.toMatchObject({ code: 'invalid-argument' });
    }
  });

  it('warns about assignments that already exist in the period', async () => {
    await congregation.collection('meetings').doc('weekend').update({ assignedUserIds: [id('away')] });
    await expect(invoke(saveUnavailablePeriod, id('away'), absence)).resolves.toMatchObject({ assignedDates: [saturday] });
  });

  it('gives the planner the absences of the requested window only', async () => {
    await invoke(saveUnavailablePeriod, id('away'), absence);
    await invoke(saveUnavailablePeriod, id('away'), { startDate: daysFromNow(200), endDate: daysFromNow(201) });
    await expect(invoke(getHospitalityPlanningAvailability, id('admin'), { congregationId, startDate: saturday, endDate: saturday }))
      .resolves.toMatchObject({ unavailable: [{ uid: id('away'), ...absence }] });
  });

  it('drops an absent person from the draft and rejects publishing if the absence came later', async () => {
    const { scheduleId } = await draft(id('away'));
    await invoke(saveUnavailablePeriod, id('away'), absence);
    await expect(invoke(publishHospitalityScheduleByManager, id('admin'), { congregationId, scheduleId, syncMeetings: false }))
      .rejects.toMatchObject({ code: 'failed-precondition', message: `away no está disponible en esa fecha (${saturday}).` });
    const saved = await draft(id('away'), { items: [
      { meetingId: 'weekend', meetingDate: saturday, meetingType: 'weekend', roleKey: 'microphoneOne', userId: id('away') },
      { meetingId: 'weekend', meetingDate: saturday, meetingType: 'weekend', roleKey: 'microphoneTwo', userId: id('free') },
    ] });
    expect(saved.droppedItems).toMatchObject([{ userId: id('away'), reason: 'La persona no está disponible en esa fecha.' }]);
    await expect(invoke(publishHospitalityScheduleByManager, id('admin'), { congregationId, scheduleId: saved.scheduleId, syncMeetings: false }))
      .resolves.toMatchObject({ ok: true });
  });

  it('rejects an absent person as substitute, late assignee and outgoing speaker', async () => {
    const { scheduleId } = await draft(id('free'));
    await invoke(publishHospitalityScheduleByManager, id('admin'), { congregationId, scheduleId, syncMeetings: false });
    await invoke(saveUnavailablePeriod, id('away'), absence);
    const unavailable = { code: 'failed-precondition', message: expect.stringContaining('no está disponible') };
    await expect(invoke(substituteHospitalityAssignmentByManager, id('admin'), {
      congregationId, scheduleId, itemId: 'weekend-microphoneOne', newUserId: id('away'),
    })).rejects.toMatchObject(unavailable);
    await expect(invoke(assignHospitalityAssignmentByManager, id('admin'), {
      congregationId, scheduleId, meetingId: 'weekend', meetingDate: saturday, meetingType: 'weekend',
      roleKey: 'microphoneTwo', newUserId: id('away'),
    })).rejects.toMatchObject(unavailable);
    await expect(invoke(createOutgoingTalkByManager, id('admin'), {
      congregationId, speakerUserId: id('away'), destinationCongregationName: 'Vecina', talkDate: saturday, talkTime: '10:00',
    })).rejects.toMatchObject(unavailable);
  });

  it('deletes the absences together with the user', async () => {
    await invoke(saveUnavailablePeriod, id('away'), absence);
    await (deleteAuthUserOnProfileDelete as unknown as { run: (event: unknown) => Promise<void> }).run({
      params: { uid: id('away') }, data: { data: () => ({ congregationId }) },
    });
    expect((await absences.doc(id('away')).get()).exists).toBe(false);
  });
});
