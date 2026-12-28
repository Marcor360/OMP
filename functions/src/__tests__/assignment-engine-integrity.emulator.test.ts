import { randomUUID } from 'node:crypto';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';

import { notifyMeetingPublicationAndChanges } from '../meetings-notifications.js';
import { deleteExpiredPlanningLists } from '../maintenance/expired-planning-lists.js';
import { createMeetingAssignmentByManager, updateMeetingByManager } from '../meetings-management.js';
import { setMeetingPublicationStatus } from '../meetings-publication.js';
import { createOutgoingTalkByManager } from '../outgoing-talks.js';
import {
  archiveHospitalityScheduleByManager,
  assignHospitalityAssignmentByManager,
  ensurePlanningMeetingsByManager,
  getHospitalityPlanningAvailability,
  publishCleaningScheduleByManager,
  publishHospitalityScheduleByManager,
  saveHospitalityScheduleDraftByManager,
  substituteHospitalityAssignmentByManager,
} from '../planning-schedules.js';
import { UNSET_TALK_TITLE } from '../shared/meeting-program-templates.js';
import { addDaysToDateKey, planningWeekStart } from '../shared/planning-meetings.js';

jest.setTimeout(60_000);
const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

type CallableLike = {
  run: (request: { data: Record<string, unknown>; auth: { uid: string; token: Record<string, unknown> } }) => Promise<unknown>;
};

describeEmulator('assignment engine integrity', () => {
  const db = getFirestore();
  const congregationId = `engine-${randomUUID()}`;
  const congregation = db.collection('congregations').doc(congregationId);
  const uid = (name: string) => `${congregationId}-${name}`;
  const admin = uid('admin');
  const people = ['ana', 'beto', 'carlos'].map(uid);
  const [first, second, third] = people;
  const today = new Date().toISOString().slice(0, 10);
  /** Domingos futuros, siempre en semanas completas. */
  const sunday = (weeks: number) => addDaysToDateKey(planningWeekStart(today), 6 + 7 * weeks);
  const at = (dateKey: string) => Timestamp.fromDate(new Date(`${dateKey}T06:00:00.000Z`));

  const call = (callable: unknown, data: Record<string, unknown>) => (callable as CallableLike)
    .run({ data: { congregationId, ...data }, auth: { uid: admin, token: { uid: admin } } });
  const schedules = congregation.collection('hospitalitySchedules');
  const meetings = congregation.collection('meetings');

  const seedMeeting = (id: string, date: string, extra: Record<string, unknown> = {}) => meetings.doc(id).set({
    type: 'weekend', meetingCategory: 'weekend', title: 'Reunión', publicationStatus: 'awaiting_assignments',
    startDate: at(date), endDate: at(date), meetingDate: at(date), assignedUserIds: [], sections: [], ...extra,
  });
  const seedSchedule = async (
    id: string, status: string, dates: [string, string], items: { meetingId: string; date: string; role: string; user: string }[]
  ) => {
    await schedules.doc(id).set({
      congregationId, title: id, startDate: dates[0], endDate: dates[1],
      monthIds: [...new Set(dates.map((date) => date.slice(0, 7)))],
      totalMeetings: 1, status, createdBy: admin, updatedBy: admin, draftRevision: 1,
      createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
      ...(status === 'published' ? { publishedAt: Timestamp.now() } : {}),
    });
    await Promise.all(items.map(({ meetingId, date, role, user }) => schedules.doc(id).collection('items')
      .doc(`${meetingId}-${role}`).set({
        congregationId, scheduleId: id, meetingId, meetingDate: date, meetingType: 'weekend',
        roleKey: role, roleLabel: role, userId: user, userNameSnapshot: user, status: 'scheduled',
      })));
  };
  const talk = (speakerUserId: string, talkDate: string) => call(createOutgoingTalkByManager, {
    speakerUserId, talkDate, destinationCongregationName: 'Vecina', talkTime: '10:00',
  });
  const assigneeOf = async (meetingId: string, role: string): Promise<string | undefined> => {
    const sections = ((await meetings.doc(meetingId).get()).get('sections') ?? []) as {
      assignments?: { assignmentKey?: string; assignees?: { assigneeUserId?: string }[] }[];
    }[];
    return sections.flatMap((section) => section.assignments ?? [])
      .find((assignment) => assignment.assignmentKey === `hospitalityMicrophones-${role}`)?.assignees?.[0]?.assigneeUserId;
  };

  beforeAll(async () => {
    await congregation.set({ isActive: true, status: 'active' });
    await db.collection('users').doc(admin).set({ congregationId, isActive: true, role: 'admin' });
    await Promise.all(people.map((id) => db.collection('users').doc(id)
      .set({ congregationId, isActive: true, role: 'user', displayName: id, isElder: true })));
  });
  afterEach(() => Promise.all(['hospitalitySchedules', 'cleaningSchedules', 'meetings', 'outgoingTalks', 'hospitalityPlanningLocks', 'notifications']
    .map((name) => db.recursiveDelete(congregation.collection(name)))));
  afterAll(() => Promise.all([
    db.recursiveDelete(congregation), ...[admin, ...people].map((id) => db.collection('users').doc(id).delete()),
  ]));

  describe('salidas a discursar', () => {
    it('no acepta una salida de alguien que ya está en la lista publicada aunque la reunión no se haya sincronizado', async () => {
      const date = sunday(1);
      await seedSchedule('s', 'published', [date, date], [{ meetingId: 'm', date, role: 'microphoneOne', user: first }]);
      await expect(talk(first, date)).rejects.toMatchObject({ code: 'failed-precondition' });
      await expect(talk(second, date)).resolves.toMatchObject({ outgoingTalkId: expect.any(String) });
    });

    it('nunca confirma a la vez la publicación y una salida de la misma persona', async () => {
      for (let round = 0; round < 6; round += 1) {
        const date = sunday(1 + round);
        const id = `race-${round}`;
        await seedMeeting(id, date);
        await seedSchedule(id, 'draft', [date, date], [{ meetingId: id, date, role: 'microphoneOne', user: first }]);
        const results = await Promise.allSettled([
          call(publishHospitalityScheduleByManager, { scheduleId: id, syncMeetings: true }), talk(first, date),
        ]);
        expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      }
    });

    it('nunca confirma a la vez una sustitución y una salida de la persona que entra', async () => {
      for (let round = 0; round < 6; round += 1) {
        const date = sunday(1 + round);
        const id = `swap-${round}`;
        await seedMeeting(id, date);
        await seedSchedule(id, 'published', [date, date], [{ meetingId: id, date, role: 'microphoneOne', user: second }]);
        const results = await Promise.allSettled([
          call(substituteHospitalityAssignmentByManager, { scheduleId: id, itemId: `${id}-microphoneOne`, newUserId: first }),
          talk(first, date),
        ]);
        expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      }
    });

    it('tampoco permite cubrir un puesto vacío con quien sale a discursar', async () => {
      const date = sunday(1);
      await seedMeeting('m', date);
      await seedSchedule('s', 'published', [date, date], []);
      await talk(first, date);
      await expect(call(assignHospitalityAssignmentByManager, {
        scheduleId: 's', meetingId: 'm', meetingDate: date, meetingType: 'weekend', roleKey: 'microphoneOne', newUserId: first,
      })).rejects.toMatchObject({ code: 'failed-precondition' });
    });
  });

  describe('lista publicada', () => {
    it('permite poner como presidente a quien ya preside la reunión, y sigue negándole otro puesto', async () => {
      const date = sunday(1);
      await seedMeeting('m', date, { chairmanUserId: first, chairman: first });
      await seedSchedule('s', 'published', [date, date], [
        { meetingId: 'm', date, role: 'chairman', user: second }, { meetingId: 'm', date, role: 'microphoneOne', user: third },
      ]);
      await expect(call(substituteHospitalityAssignmentByManager, {
        scheduleId: 's', itemId: 'm-microphoneOne', newUserId: first,
      })).rejects.toMatchObject({ code: 'failed-precondition' });
      await expect(call(substituteHospitalityAssignmentByManager, {
        scheduleId: 's', itemId: 'm-chairman', newUserId: first,
      })).resolves.toMatchObject({ ok: true });

      await schedules.doc('s').collection('items').doc('m-chairman').delete();
      await expect(call(assignHospitalityAssignmentByManager, {
        scheduleId: 's', meetingId: 'm', meetingDate: date, meetingType: 'weekend', roleKey: 'chairman', newUserId: first,
      })).resolves.toMatchObject({ ok: true });
    });

    it('la sincronización no repone a la persona que se acaba de sustituir', async () => {
      const dates = [1, 2, 3, 4].map(sunday);
      await Promise.all(dates.map((date, index) => seedMeeting(`m${index}`, date)));
      await seedSchedule('s', 'published', [dates[0], dates[3]],
        dates.map((date, index) => ({ meetingId: `m${index}`, date, role: 'microphoneOne', user: first })));
      for (const target of [second, third, first, second]) {
        await Promise.all([
          call(publishHospitalityScheduleByManager, { scheduleId: 's', syncMeetings: true }),
          ...dates.map((_, index) => call(substituteHospitalityAssignmentByManager, {
            scheduleId: 's', itemId: `m${index}-microphoneOne`, newUserId: target,
          })),
        ]);
        const synced = await Promise.all(dates.map((_, index) => assigneeOf(`m${index}`, 'microphoneOne')));
        expect(synced).toEqual(dates.map(() => target));
      }
    });
  });

  it('al sustituir, quien sigue en su puesto conserva su aviso enviado y el lector nuevo queda pendiente', async () => {
    const date = sunday(1);
    await seedMeeting('m', date);
    await seedSchedule('s', 'draft', [date, date], [
      { meetingId: 'm', date, role: 'microphoneOne', user: first }, { meetingId: 'm', date, role: 'watchtowerReader', user: second },
    ]);
    await call(publishHospitalityScheduleByManager, { scheduleId: 's', syncMeetings: true });
    type Assignee = { assigneeUserId?: string; publishNotificationSentAt?: Timestamp };
    type Section = { assignments: { assignees: Assignee[] }[] };
    const sent = Timestamp.now();
    const synced = (await meetings.doc('m').get()).get('sections') as Section[];
    await meetings.doc('m').update({ sections: synced.map((section) => ({
      ...section,
      assignments: section.assignments.map((assignment) => ({
        ...assignment, assignees: assignment.assignees.map((assignee) => ({ ...assignee, publishNotificationSentAt: sent })),
      })),
    })) });

    await call(substituteHospitalityAssignmentByManager, { scheduleId: 's', itemId: 'm-watchtowerReader', newUserId: third });
    const assignees = ((await meetings.doc('m').get()).get('sections') as Section[])
      .flatMap(({ assignments }) => assignments).flatMap((assignment) => assignment.assignees);
    expect(assignees.map(({ assigneeUserId, publishNotificationSentAt }) => [assigneeUserId, Boolean(publishNotificationSentAt)]).sort())
      .toEqual([[first, true], [third, false]].sort());
  });

  it('el editor de la reunión no puede quitar a la persona de una lista publicada, pero sí de una archivada', async () => {
    const date = sunday(1);
    await seedMeeting('m', date);
    await seedSchedule('s', 'draft', [date, date], [
      { meetingId: 'm', date, role: 'microphoneOne', user: first }, { meetingId: 'm', date, role: 'watchtowerReader', user: second },
    ]);
    await expect(call(publishHospitalityScheduleByManager, { scheduleId: 's', syncMeetings: true }))
      .resolves.toMatchObject({ syncedMeetings: 1, missingMeetings: 0 });
    type Section = { sectionKey: string; assignments: { assignees: { assigneeUserId?: string }[] }[] };
    const sections = (await meetings.doc('m').get()).get('sections') as Section[];
    const save = (next: Section[]) => call(updateMeetingByManager, {
      meetingId: 'm', scope: 'assignments', meetingData: { sections: next },
    });
    const without = (user: string) => sections.map((section) => ({
      ...section,
      assignments: section.assignments.map((assignment) => ({
        ...assignment, assignees: assignment.assignees.filter(({ assigneeUserId }) => assigneeUserId !== user),
      })),
    }));

    await expect(save(sections)).resolves.toEqual({ ok: true });
    await expect(save(without(first))).rejects.toMatchObject({ code: 'failed-precondition' });
    await expect(save(without(second))).rejects.toMatchObject({ code: 'failed-precondition' });
    expect(await assigneeOf('m', 'microphoneOne')).toBe(first);
    await call(archiveHospitalityScheduleByManager, { scheduleId: 's' });
    await expect(save(without(first))).resolves.toEqual({ ok: true });
  });

  describe('máximos mensuales separados', () => {
    const setProfile = (id: string, data: Record<string, unknown>) => db.collection('users').doc(id).update(data);
    /** Dos domingos del mismo mes, siempre futuros. */
    const sameMonth = (): [string, string] => {
      const week = [1, 2, 3].find((weeks) => sunday(weeks).slice(0, 7) === sunday(weeks + 1).slice(0, 7))!;
      return [sunday(week), sunday(week + 1)];
    };
    afterEach(() => Promise.all(people.map((id) => setProfile(id, {
      participation: FieldValue.delete(), monthlyLimits: FieldValue.delete(),
    }))));

    it('las listas de acomodadores y las salidas a discursar no se descuentan entre sí', async () => {
      const [one, two] = sameMonth();
      await setProfile(first, {
        participation: { roles: ['microphone', 'speaker'], monthlyLimit: 1 }, monthlyLimits: { outgoingTalks: 1 },
      });
      await seedMeeting('m', two);
      await seedSchedule('s', 'draft', [two, two], [{ meetingId: 'm', date: two, role: 'microphoneOne', user: first }]);
      await talk(first, one);
      await expect(call(publishHospitalityScheduleByManager, { scheduleId: 's', syncMeetings: false }))
        .resolves.toMatchObject({ ok: true });
    });

    it('rechaza la salida que supera el máximo y sin máximo no limita', async () => {
      const [one, two] = sameMonth();
      await setProfile(first, { monthlyLimits: { outgoingTalks: 1 } });
      await talk(first, one);
      await expect(talk(first, two)).rejects.toMatchObject({ code: 'failed-precondition' });
      await talk(second, one);
      await expect(talk(second, two)).resolves.toMatchObject({ outgoingTalkId: expect.any(String) });
    });

    it('no supera el máximo de partes con guardados simultáneos, semanas entre dos meses ni al mover la reunión', async () => {
      const [one, two] = sameMonth();
      const withConductor = (user?: string) => ({ sections: [{
        sectionKey: 'weekendAssignments', title: 'Fin de semana', order: 1, isEnabled: true,
        assignments: [{
          assignmentKey: 'conductor', sectionKey: 'weekendAssignments', title: 'Conductor del Estudio de La Atalaya',
          roleLabel: 'Conductor', order: 1, assignmentScope: 'internal',
          assignees: user ? [{ id: 'a', assigneeType: 'registeredUser', assigneeUserId: user, assigneeNameSnapshot: user }] : [],
        }],
      }] });
      const save = (meetingId: string) => call(updateMeetingByManager, {
        meetingId, scope: 'assignments', meetingData: withConductor(first),
      });
      await setProfile(first, { monthlyLimits: { meetingParts: 1 } });

      for (let round = 0; round < 4; round += 1) {
        await seedMeeting('uno', one, withConductor());
        await seedMeeting('dos', two, withConductor());
        const results = await Promise.allSettled([save('uno'), save('dos')]);
        expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      }

      // La semana empieza en el mes anterior, pero la reunión es de este mes.
      const firstDay = `${two.slice(0, 7)}-01`;
      await seedMeeting('uno', firstDay, { ...withConductor(first), startDate: at(addDaysToDateKey(firstDay, -5)) });
      await seedMeeting('dos', two, withConductor());
      await expect(save('dos')).rejects.toMatchObject({ code: 'failed-precondition' });

      // Al pasar a un mes donde ya cumplió su máximo, la parte cuenta como nueva.
      const otherMonth = [3, 4, 5, 6, 7].map(sunday).find((date) => date.slice(0, 7) > two.slice(0, 7))!;
      await seedMeeting('tres', otherMonth, withConductor(first));
      const move = (date: string) => call(updateMeetingByManager, {
        meetingId: 'tres', meetingData: { title: 'Reunión', startDate: at(date), endDate: at(date), meetingDate: at(date) },
      });
      await meetings.doc('dos').delete();
      await expect(move(two)).rejects.toMatchObject({
        code: 'failed-precondition', message: expect.stringContaining('máximo de partes'),
      });
      await expect(move(addDaysToDateKey(otherMonth, 0))).resolves.toEqual({ ok: true });
    });

    it('rechaza la parte que supera el máximo, sin bloquear lo que ya estaba guardado', async () => {
      const [one, two] = sameMonth();
      const conductor = (user?: string) => [{
        sectionKey: 'weekendAssignments', title: 'Fin de semana', order: 1, isEnabled: true,
        assignments: [{
          assignmentKey: 'conductor', sectionKey: 'weekendAssignments', title: 'Conductor del Estudio de La Atalaya',
          roleLabel: 'Conductor', order: 1, assignmentScope: 'internal',
          assignees: user ? [{ id: 'a', assigneeType: 'registeredUser', assigneeUserId: user, assigneeNameSnapshot: user }] : [],
        }],
      }];
      const save = (meetingId: string, user?: string) => call(updateMeetingByManager, {
        meetingId, scope: 'assignments', meetingData: { sections: conductor(user) },
      });
      await seedMeeting('uno', one, { sections: conductor() });
      await seedMeeting('dos', two, { sections: conductor() });
      await setProfile(first, { monthlyLimits: { meetingParts: 1 } });

      await expect(save('uno', first)).resolves.toEqual({ ok: true });
      await expect(save('dos', first)).rejects.toMatchObject({ code: 'failed-precondition' });
      await expect(save('dos', second)).resolves.toEqual({ ok: true });
      await setProfile(first, { monthlyLimits: FieldValue.delete() });
      await expect(save('dos', first)).resolves.toEqual({ ok: true });
      await setProfile(first, { monthlyLimits: { meetingParts: 1 } });
      await expect(save('dos', first)).resolves.toEqual({ ok: true });
    });
  });

  describe('borradores y archivado', () => {
    it('dos primeros guardados simultáneos del mismo periodo no crean dos borradores', async () => {
      const date = sunday(1);
      await seedMeeting('m', date);
      const save = (user: string, roleKey: string) => call(saveHospitalityScheduleDraftByManager, {
        title: 'Lista', startDate: date, endDate: date, optionalRoles: {}, expectedRevision: null,
        items: [{ meetingId: 'm', meetingDate: date, meetingType: 'weekend', roleKey, userId: user }],
      });
      const results = await Promise.allSettled([save(first, 'microphoneOne'), save(second, 'microphoneTwo')]);
      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      expect(results.find(({ status }) => status === 'rejected')).toMatchObject({ reason: { code: 'aborted' } });
      expect((await schedules.get()).size).toBe(1);
    });

    it('rechaza asignaciones fuera del periodo de la lista', async () => {
      const date = sunday(1);
      await seedMeeting('m', sunday(3));
      await expect(call(saveHospitalityScheduleDraftByManager, {
        title: 'Lista', startDate: date, endDate: date, optionalRoles: {}, expectedRevision: null,
        items: [{ meetingId: 'm', meetingDate: sunday(3), meetingType: 'weekend', roleKey: 'microphoneOne', userId: first }],
      })).rejects.toMatchObject({ code: 'invalid-argument' });
    });

    it('archivar una lista publicada conserva en el historial lo que ya se cumplió', async () => {
      const past = sunday(-2);
      const next = sunday(1);
      await seedSchedule('s', 'published', [past, next], [
        { meetingId: 'past', date: past, role: 'microphoneOne', user: first },
        { meetingId: 'next', date: next, role: 'microphoneOne', user: second },
      ]);
      await expect(call(archiveHospitalityScheduleByManager, { scheduleId: 's' })).resolves.toMatchObject({ cancelledItems: 1 });
      const { history } = await call(getHospitalityPlanningAvailability, { startDate: today, endDate: next }) as {
        history: { uid: string; date: string }[];
      };
      expect(history).toEqual([expect.objectContaining({ uid: first, date: past })]);
    });

    it('la limpieza mensual borra la lista tres meses después de su mes, con su historial', async () => {
      await seedSchedule('enero', 'archived', ['2027-01-03', '2027-01-31'], [
        { meetingId: 'm', date: '2027-01-31', role: 'microphoneOne', user: first },
      ]);
      await seedSchedule('febrero', 'archived', ['2027-01-31', '2027-02-01'], [
        { meetingId: 'm', date: '2027-01-31', role: 'microphoneOne', user: first },
      ]);
      await seedSchedule('borrador', 'draft', ['2027-01-03', '2027-01-31'], []);
      const ids = async () => (await schedules.get()).docs.map(({ id }) => id).sort();

      await deleteExpiredPlanningLists(new Date('2027-04-30T12:00:00.000Z'));
      expect(await ids()).toEqual(['borrador', 'enero', 'febrero']);
      await expect(deleteExpiredPlanningLists(new Date('2027-05-01T07:00:00.000Z'))).resolves.toMatchObject({ errors: 0 });
      expect(await ids()).toEqual(['borrador', 'febrero']);
      expect((await schedules.doc('enero').collection('items').get()).empty).toBe(true);
      expect((await schedules.doc('febrero').collection('items').get()).size).toBe(1);
    });

    it('archivar a la vez que se cubre un puesto no deja asignaciones activas en la lista archivada', async () => {
      for (let round = 0; round < 6; round += 1) {
        const date = sunday(1 + round);
        const id = `archive-${round}`;
        await seedMeeting(id, date);
        await seedSchedule(id, 'published', [date, date], [{ meetingId: id, date, role: 'microphoneTwo', user: second }]);
        await Promise.allSettled([
          call(assignHospitalityAssignmentByManager, {
            scheduleId: id, meetingId: id, meetingDate: date, meetingType: 'weekend', roleKey: 'microphoneOne', newUserId: first,
          }),
          call(archiveHospitalityScheduleByManager, { scheduleId: id }),
        ]);
        const active = await schedules.doc(id).collection('items').where('status', '==', 'scheduled').get();
        expect(active.size).toBe(0);
      }
    });
  });

  it('crea la reunión que falta aunque la original de ese día se haya movido a otra semana', async () => {
    const [from, to] = [sunday(1), sunday(2)];
    const create = () => call(ensurePlanningMeetingsByManager, {
      startDate: from, endDate: from, midweekDay: 3, weekendDay: 0, timeZone: 'America/Mexico_City',
    });
    await expect(create()).resolves.toMatchObject({ createdWeekend: 1 });
    await meetings.doc(`planning-${from}-weekend`).update({ startDate: at(to), endDate: at(to), meetingDate: at(to) });
    await expect(create()).resolves.toMatchObject({ createdWeekend: 1 });
    expect((await meetings.get()).size).toBe(2);
    await expect(create()).resolves.toMatchObject({ createdWeekend: 0, existing: 1 });
  });

  it('marcar los avisos enviados no deshace un cambio hecho mientras se enviaban', async () => {
    const date = sunday(1);
    const sections = (user: string) => [{
      sectionKey: 'hospitalityMicrophones', title: 'Micrófonos', order: 0, isEnabled: true, sectionType: 'dynamic',
      assignments: [{
        assignmentKey: 'hospitalityMicrophones-microphoneOne', sectionKey: 'hospitalityMicrophones', title: 'Micrófono 1',
        assignmentScope: 'internal',
        assignees: [{ id: `microphoneOne-${user}`, assigneeType: 'registeredUser', assigneeUserId: user, assigneeNameSnapshot: user }],
      }],
    }];
    await seedMeeting('m', date, { publicationStatus: 'published', sections: sections(first), assignedUserIds: [first] });
    const stale = await meetings.doc('m').get();
    await meetings.doc('m').update({ sections: sections(second), assignedUserIds: [second] });

    await notifyMeetingPublicationAndChanges.run({
      params: { congregationId, meetingId: 'm' }, data: { before: stale, after: stale },
    } as unknown as Parameters<typeof notifyMeetingPublicationAndChanges.run>[0]);
    expect(await assigneeOf('m', 'microphoneOne')).toBe(second);

    const current = await meetings.doc('m').get();
    await notifyMeetingPublicationAndChanges.run({
      params: { congregationId, meetingId: 'm' }, data: { before: stale, after: current },
    } as unknown as Parameters<typeof notifyMeetingPublicationAndChanges.run>[0]);
    const [section] = (await meetings.doc('m').get()).get('sections');
    expect(section.assignments[0].assignees[0].publishNotificationSentAt).toBeInstanceOf(Timestamp);
  });

  it.each([
    ['sigue publicada si la publicó una persona', { publishedAt: Timestamp.now() }, 'published'],
    ['vuelve a revisión si nadie la publicó', {}, 'awaiting_assignments'],
  ])('al sustituir, una reunión del planificador %s', async (_case, extra, expected) => {
    const date = sunday(1);
    const id = `planning-${date}-weekend`;
    await seedMeeting(id, date, { publicationStatus: 'published', ...extra });
    await seedSchedule('s', 'published', [date, date], [{ meetingId: id, date, role: 'microphoneOne', user: first }]);

    await call(substituteHospitalityAssignmentByManager, {
      scheduleId: 's', itemId: `${id}-microphoneOne`, newUserId: second,
    });

    expect((await meetings.doc(id).get()).get('publicationStatus')).toBe(expected);
    expect(await assigneeOf(id, 'microphoneOne')).toBe(second);
  });

  it('la limpieza publicada lleva la fecha de su reunión y no la medianoche UTC', async () => {
    const date = sunday(1);
    await seedMeeting('m', date);
    const schedule = congregation.collection('cleaningSchedules').doc('c');
    await schedule.set({
      congregationId, title: 'c', startDate: date, endDate: date, monthIds: [date.slice(0, 7)],
      totalMeetings: 1, status: 'draft', createdBy: admin, updatedBy: admin,
      createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
    await schedule.collection('items').doc('i').set({
      congregationId, scheduleId: 'c', meetingId: 'm', meetingDate: date, meetingType: 'weekend',
      cleaningGroupId: 'g', cleaningGroupName: 'Grupo', status: 'scheduled',
    });

    await expect(call(publishCleaningScheduleByManager, { scheduleId: 'c', syncMeetings: true }))
      .resolves.toMatchObject({ syncedMeetings: 1 });

    const cleaning = await meetings.doc('m').collection('assignments').doc('cleaning-g').get();
    expect([cleaning.get('date'), cleaning.get('dueDate')]).toEqual([at(date), at(date)]);
  });

  it('no publica el fin de semana mientras falten el tema del discurso y el de La Atalaya', async () => {
    const date = sunday(1);
    const part = (assignmentKey: string, title: string, user?: string) => ({
      assignmentKey, title, assignmentScope: user ? 'internal' : 'informational',
      assignees: user ? [{ id: user, assigneeType: 'registeredUser', assigneeUserId: user, assigneeNameSnapshot: user }] : [],
    });
    const save = (topic: string, theme: string) => call(updateMeetingByManager, {
      meetingId: 'm', scope: 'assignments', meetingData: { sections: [
        { sectionKey: 'publicTalk', title: 'DISCURSO PUBLICO', order: 0, isEnabled: true,
          assignments: [part('topic', topic), part('speaker', 'Discursante', first)] },
        { sectionKey: 'weekendAssignments', title: 'ESTUDIO DE LA ATALAYA', order: 1, isEnabled: true,
          assignments: [part('theme', theme), part('conductor', 'Conductor', second), part('reader', 'Lector', third)] },
      ] },
    });
    const publish = () => call(setMeetingPublicationStatus, { meetingId: 'm', publicationStatus: 'published' });
    await seedMeeting('m', date);

    for (const topic of ['', UNSET_TALK_TITLE]) {
      await save(topic, '');
      await expect(publish()).resolves.toMatchObject({ ok: false, errors: [
        'Sesion 1: El nombre del discurso publico es obligatorio.',
        'Sesion 1: El tema del Estudio de La Atalaya es obligatorio.',
      ] });
    }
    await save('Tema del discurso', 'Tema del estudio');
    await expect(publish()).resolves.toMatchObject({ ok: true });
  });

  it.each([
    ['permite', 'encargado', 'fulfilled'],
    ['rechaza', 'auxiliar', 'rejected'],
  ])('%s asignar partes al %s de reuniones, sin darle otras asignaciones', async (_case, position, expected) => {
    const leader = uid('reuniones');
    await db.collection('users').doc(leader).set({
      congregationId, isActive: true, role: 'user', servicePosition: position, serviceDepartment: 'reuniones',
    });
    await seedMeeting('m', sunday(1));
    const run = (callable: unknown, data: Record<string, unknown>) => (callable as CallableLike)
      .run({ data: { congregationId, meetingId: 'm', ...data }, auth: { uid: leader, token: { uid: leader } } });
    try {
      const [parts, individual] = await Promise.allSettled([
        run(updateMeetingByManager, { scope: 'assignments', meetingData: { sections: [] } }),
        run(createMeetingAssignmentByManager, { assignmentData: { title: 'Hospitalidad' } }),
      ]);
      expect([parts.status, individual.status]).toEqual([expected, 'rejected']);
    } finally {
      await db.collection('users').doc(leader).delete();
    }
  });
});
