import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { expect, type Page } from '@playwright/test';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { randomUUID } from 'node:crypto';

import {
  asMember, asServer, callAs, readCollection, readDocument, seedMembers, test, type CallableOutcome, type Member,
} from './fixtures';

const SLOW = { timeout: 20_000 };
const PUBLISH_LIST = 'publishHospitalityScheduleByManager';

/** Próximo sábado a más de una semana, para no depender del día en que corre la prueba. */
const weekendDay = (): string => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 7 + ((6 - date.getUTCDay() + 7) % 7));
  return date.toISOString().slice(0, 10);
};

const succeeded = (outcome: CallableOutcome): unknown => {
  expect(outcome).toMatchObject({ ok: true });
  return (outcome as { data: unknown }).data;
};

const noticesFor = async (environment: RulesTestEnvironment, member: Member) =>
  (await readCollection(environment, `congregations/${member.congregationId}/notifications`))
    .filter(({ userId }) => userId === member.uid);

const titlesFor = async (environment: RulesTestEnvironment, member: Member) =>
  (await noticesFor(environment, member)).map(({ title }) => title).sort();

const seedMeeting = async (environment: RulesTestEnvironment, congregationId: string, publicationStatus: string) => {
  const day = weekendDay();
  const date = new Date(`${day}T18:00:00.000Z`);
  await asServer(environment, (database) => setDoc(doc(database, `congregations/${congregationId}/meetings/weekend`), {
    congregationId, type: 'weekend', meetingCategory: 'weekend', title: 'Reunión pública de prueba', status: 'scheduled',
    startDate: date, endDate: date, meetingDate: date, publicationStatus, sections: [], createdAt: date, updatedAt: date,
    ...(publicationStatus === 'published' ? { publishedAt: date } : {}),
  }));
  return day;
};

const seedHospitalityDraft = async (environment: RulesTestEnvironment, manager: Member, assigned: Member, publicationStatus: string) => {
  const { congregationId } = manager;
  const day = await seedMeeting(environment, congregationId, publicationStatus);
  const now = new Date();
  const audit = { createdBy: manager.uid, updatedBy: manager.uid, createdAt: now, updatedAt: now };
  const path = `congregations/${congregationId}/hospitalitySchedules/list`;
  await asServer(environment, async (database) => {
    await setDoc(doc(database, path), {
      congregationId, title: 'Lista de prueba', startDate: day, endDate: day, monthIds: [day.slice(0, 7)],
      totalMeetings: 1, status: 'draft', ...audit,
    });
    await setDoc(doc(database, `${path}/items/microphone`), {
      congregationId, scheduleId: 'list', meetingId: 'weekend', meetingDate: day, meetingType: 'weekend',
      roleKey: 'microphoneOne', roleLabel: 'Micrófono 1', userId: assigned.uid, userNameSnapshot: assigned.displayName,
      status: 'scheduled', ...audit,
    });
  });
  return { path, day, payload: { congregationId, scheduleId: 'list', syncMeetings: true } };
};

const sendReport = async (page: Page, open: string, studies: string) => {
  await page.getByRole('button', { name: open }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Participé').or(dialog.getByRole('checkbox')).first().click();
  await dialog.getByRole('textbox').first().fill(studies);
  await dialog.getByRole('button').last().click();
};

test('a monthly report reaches the preaching manager once, and nobody else', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['user', 'preachingManager', 'supervisor']);
  const [user, manager, supervisor] = await Promise.all([
    openSession(members.user, { path: '/preaching', mobile: true }),
    openSession(members.preachingManager, { path: '/preaching/manager' }),
    openSession(members.supervisor, { path: '/preaching/manager' }),
  ]);
  user.on('dialog', (dialog) => void dialog.accept());
  await expect(manager.getByText('Actualizar informes')).toBeVisible(SLOW);
  await expect(supervisor.getByText('Acceso denegado')).toBeVisible(SLOW);

  await sendReport(user, 'Enviar informe mensual', '2');
  await expect(user.getByRole('button', { name: 'Editar informe' })).toBeVisible(SLOW);
  await manager.getByRole('button', { name: 'Actualizar informes' }).click();
  await expect(manager.getByText('Estudios', { exact: true }).last()).toBeVisible(SLOW);

  const month = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
  const reports = `congregations/${congregationId}/preachingReports/${month}/submissions`;
  const report = (await readCollection(environment, reports))[0];
  expect(report, reports).toMatchObject({ userId: members.user.uid, bibleStudies: 2 });
  await expect(getDocs(collection(asMember(environment, members.supervisor), reports))).rejects.toMatchObject({ code: 'permission-denied' });
});

test('an absence reaches the person who assigns and blocks the assignment on the server', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['hospitalityManager', 'elder', 'servant', 'user']);
  const { payload, day } = await seedHospitalityDraft(environment, members.hospitalityManager, members.elder, 'awaiting_assignments');
  succeeded(await callAs(members.elder, 'saveUnavailablePeriod', { congregationId, startDate: day, endDate: day }));

  const absence = `congregations/${congregationId}/unavailability/${members.elder.uid}`;
  expect((await getDoc(doc(asMember(environment, members.hospitalityManager), absence))).exists()).toBe(true);
  await expect(getDoc(doc(asMember(environment, members.user), absence))).rejects.toMatchObject({ code: 'permission-denied' });
  const planner = await openSession(members.hospitalityManager, { path: '/assignments/unavailability' });
  await expect(planner.getByText(members.elder.displayName).first()).toBeVisible(SLOW);

  expect(await callAs(members.hospitalityManager, PUBLISH_LIST, payload)).toMatchObject({ ok: false, status: 'FAILED_PRECONDITION' });
  expect(await noticesFor(environment, members.elder)).toHaveLength(0);
});

for (const status of ['awaiting_assignments', 'published']) {
  test(`publishing a list with a ${status} meeting notifies only who is assigned, and so does a substitution`, async ({ environment, openSession }) => {
    const { congregationId, members } = await seedMembers(environment, ['hospitalityManager', 'elder', 'servant', 'user']);
    const { path, payload } = await seedHospitalityDraft(environment, members.hospitalityManager, members.elder, status);
    const [assigned, substitute] = await Promise.all([
      openSession(members.elder, { path: '/notifications', mobile: true }),
      openSession(members.servant, { path: '/notifications', mobile: true }),
    ]);
    await expect(assigned.getByText('No tienes notificaciones')).toBeVisible(SLOW);
    expect(await callAs(members.user, PUBLISH_LIST, payload)).toMatchObject({ ok: false, status: 'PERMISSION_DENIED' });

    succeeded(await callAs(members.hospitalityManager, PUBLISH_LIST, payload));
    await expect(assigned.getByText('Lista de asignaciones publicada')).toBeVisible(SLOW);
    const byMeeting = status === 'published' ? ['Tienes una nueva asignación'] : [];
    const published = ['Lista de asignaciones publicada', ...byMeeting];
    await expect.poll(() => titlesFor(environment, members.elder), SLOW).toEqual(published);
    succeeded(await callAs(members.hospitalityManager, PUBLISH_LIST, payload));

    succeeded(await callAs(members.hospitalityManager, 'substituteHospitalityAssignmentByManager',
      { congregationId, scheduleId: 'list', itemId: 'microphone', newUserId: members.servant.uid }));
    expect(await readDocument(environment, `${path}/items/microphone`)).toMatchObject({ userId: members.servant.uid });
    await expect(substitute.getByText('Tienes una nueva asignación')).toHaveCount(1, SLOW);
    await expect(assigned.getByText('Ya no tienes una asignación')).toHaveCount(1, SLOW);
    expect(await titlesFor(environment, members.servant)).toEqual(['Tienes una nueva asignación']);
    expect(await titlesFor(environment, members.elder)).toEqual([...published, 'Ya no tienes una asignación']);
    expect(await noticesFor(environment, members.user)).toHaveLength(0);
  });
}

test('a published event reaches its audience and disappears when it is deleted', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['eventsSupervisor', 'user', 'supervisor']);
  const outsiders = await seedMembers(environment, ['user'], 'Otra congregación');
  const user = await openSession(members.user, { path: '/notifications', mobile: true });
  const eventData = { type: 'reunion_especial', title: 'Reunión de prueba', startDate: weekendDay(), location: 'Salón' };
  expect(await callAs(members.supervisor, 'createEventByManager', { congregationId, eventData })).toMatchObject({ ok: false, status: 'PERMISSION_DENIED' });

  const requestId = randomUUID();
  const { eventId } = succeeded(await callAs(members.eventsSupervisor, 'createEventByManager', { congregationId, requestId, eventData })) as { eventId: string };
  succeeded(await callAs(members.eventsSupervisor, 'createEventByManager', { congregationId, requestId, eventData }));
  await expect(user.getByText('Nueva información de evento')).toHaveCount(1, SLOW);
  await user.goto('/');
  await expect(user.getByText('Reunión de prueba').first()).toBeVisible(SLOW);
  expect(await noticesFor(environment, members.user)).toHaveLength(1);
  expect(await noticesFor(environment, outsiders.members.user)).toHaveLength(0);

  succeeded(await callAs(members.eventsSupervisor, 'deleteEventByManager', { congregationId, eventId }));
  await expect.poll(() => noticesFor(environment, members.user), SLOW).toHaveLength(0);
  // Inicio no escucha en vivo: el evento borrado desaparece al volver a entrar.
  await user.reload();
  await expect(user.getByText('Próximas reuniones')).toBeVisible(SLOW);
  await expect(user.getByText('Reunión de prueba')).toHaveCount(0, SLOW);
});

test('a cleaning program notifies the members of the group and nobody else', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['cleaningManager', 'user', 'elder']);
  const day = await seedMeeting(environment, congregationId, 'published');
  const created = succeeded(await callAs(members.cleaningManager, 'createCleaningGroupByManager',
    { congregationId, name: 'Grupo Norte', description: '', groupType: 'standard' })) as { groupId: string };
  succeeded(await callAs(members.cleaningManager, 'addCleaningGroupMembersByManager',
    { congregationId, groupId: created.groupId, userIds: [members.user.uid] }));
  const now = new Date();
  const audit = { createdBy: members.cleaningManager.uid, updatedBy: members.cleaningManager.uid, createdAt: now, updatedAt: now };
  const path = `congregations/${congregationId}/cleaningSchedules/program`;
  await asServer(environment, async (database) => {
    await setDoc(doc(database, path), { congregationId, title: 'Programa', startDate: day, endDate: day, monthIds: [day.slice(0, 7)], totalMeetings: 1, status: 'draft', ...audit });
    await setDoc(doc(database, `${path}/items/weekend`), {
      congregationId, scheduleId: 'program', meetingId: 'weekend', meetingDate: day, meetingType: 'weekend',
      cleaningGroupId: created.groupId, cleaningGroupName: 'Grupo Norte', status: 'scheduled', ...audit,
    });
  });
  const user = await openSession(members.user, { path: '/notifications', mobile: true });
  succeeded(await callAs(members.cleaningManager, 'publishCleaningScheduleByManager', { congregationId, scheduleId: 'program', syncMeetings: true }));
  await expect.poll(() => noticesFor(environment, members.user), SLOW).toHaveLength(1);
  await expect(user.getByText('No tienes notificaciones')).toHaveCount(0, SLOW);
  expect(await noticesFor(environment, members.elder)).toHaveLength(0);
  await user.goto('/cleaning');
  await expect(user.getByText('Grupo Norte').first()).toBeVisible(SLOW);
});

test('nobody reads or alters the notices of another person', async ({ environment }) => {
  const { congregationId, members } = await seedMembers(environment, ['admin', 'user', 'elder']);
  const path = `congregations/${congregationId}/notifications/own`;
  await asServer(environment, (database) => setDoc(doc(database, path), {
    notificationId: 'own', userId: members.user.uid, userIds: [members.user.uid], congregationId, type: 'assignment',
    category: 'platform', title: 'Privado', body: 'Privado', isRead: false, createdAt: new Date(),
  }));
  expect((await getDoc(doc(asMember(environment, members.user), path))).exists()).toBe(true);
  const other = asMember(environment, members.elder);
  await expect(getDoc(doc(other, path))).rejects.toMatchObject({ code: 'permission-denied' });
  await expect(getDocs(query(collection(other, `congregations/${congregationId}/notifications`), where('userId', '==', members.user.uid))))
    .rejects.toMatchObject({ code: 'permission-denied' });
  await expect(setDoc(doc(other, `congregations/${congregationId}/notifications/forged`), { userId: members.user.uid, congregationId, title: 'Falso' }))
    .rejects.toMatchObject({ code: 'permission-denied' });
});
