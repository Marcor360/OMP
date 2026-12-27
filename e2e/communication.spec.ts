import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { expect, type Page } from '@playwright/test';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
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
  expect(outcome).toEqual(expect.objectContaining({ ok: true }));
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

  await sendReport(user, 'Editar informe', '5');
  await expect.poll(async () => (await readCollection(environment, reports)).map(({ bibleStudies }) => bibleStudies), SLOW).toEqual([5]);
  await manager.getByRole('button', { name: 'Actualizar informes' }).click();
  await expect(manager.getByText(members.user.displayName)).toHaveCount(1, SLOW);
});

test('the preaching manager reminds only whoever has not sent the report', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['user', 'elder', 'preachingManager', 'admin']);
  const [pending, sender, manager] = await Promise.all([
    openSession(members.user, { path: '/notifications', mobile: true }),
    openSession(members.elder, { path: '/preaching', mobile: true }),
    openSession(members.preachingManager, { path: '/preaching/manager', mobile: true }),
  ]);
  for (const page of [sender, manager]) page.on('dialog', (dialog) => void dialog.accept());
  await sendReport(sender, 'Enviar informe mensual', '1');
  await expect(sender.getByRole('button', { name: 'Editar informe' })).toBeVisible(SLOW);
  await manager.getByRole('button', { name: 'Actualizar informes' }).click();

  await manager.getByRole('button', { name: 'Recordar a quienes faltan (3)' }).click();
  await expect(pending.getByText('Falta tu informe de predicación')).toHaveCount(1, SLOW);
  expect(await noticesFor(environment, members.elder)).toHaveLength(0);
  const month = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
  expect(await callAs(members.admin, 'remindMissingPreachingReports', { monthId: month })).toMatchObject({ ok: false, status: 'PERMISSION_DENIED' });

  await pending.getByText('Falta tu informe de predicación').click();
  await expect(pending.getByRole('dialog')).toBeVisible(SLOW);
});

test('a corrected phone reaches whoever manages people', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['admin', 'user']);
  await updateDoc(doc(asMember(environment, members.user), 'users', members.user.uid), {
    phone: '5559876543', updatedBy: members.user.uid, updatedAt: serverTimestamp(),
  });
  const admin = await openSession(members.admin, { path: `/users/${members.user.uid}` });
  await expect(admin.getByText('5559876543')).toBeVisible(SLOW);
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

test('a substitution in a planned meeting tells the new person at once, because the meeting returns to preparation', async ({ environment }) => {
  const { congregationId, members } = await seedMembers(environment, ['hospitalityManager', 'elder', 'servant']);
  const { payload } = await seedHospitalityDraft(environment, members.hospitalityManager, members.elder, 'awaiting_assignments');
  succeeded(await callAs(members.hospitalityManager, PUBLISH_LIST, payload));
  // El aviso de la lista sale después de publicar y lee a los asignados de ese momento: esperar antes de sustituir.
  await expect.poll(() => titlesFor(environment, members.elder), SLOW).toEqual(['Lista de asignaciones publicada']);
  await asServer(environment, (database) => updateDoc(doc(database, `congregations/${congregationId}/meetings/weekend`), {
    origin: 'hospitalityPlanning', publicationStatus: 'published',
  }));

  succeeded(await callAs(members.hospitalityManager, 'substituteHospitalityAssignmentByManager', {
    congregationId, scheduleId: 'list', itemId: 'microphone', newUserId: members.servant.uid,
  }));
  expect(await readDocument(environment, `congregations/${congregationId}/meetings/weekend`)).toMatchObject({ publicationStatus: 'awaiting_assignments' });
  expect(await titlesFor(environment, members.servant)).toEqual(['Tienes una nueva asignación']);
});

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

test('an announcement is written, read and corrected from the events section', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['eventsSupervisor', 'user']);
  const manager = await openSession(members.eventsSupervisor, { path: '/events/create' });
  await manager.getByRole('button', { name: 'Anuncio', exact: true }).click(SLOW);
  await expect(manager.getByLabel('Lugar', { exact: true })).toHaveCount(0);
  await manager.getByLabel('Título del evento').fill('Cambio de horario');
  await manager.getByLabel('Texto del anuncio').fill('La reunión empieza a las 18:00.');
  await manager.getByRole('button', { name: 'Publicar evento' }).click();

  await expect.poll(() => noticesFor(environment, members.user), SLOW).toHaveLength(1);
  const user = await openSession(members.user, { path: '/notifications', mobile: true });
  await user.getByText('La reunión empieza a las 18:00.').click(SLOW);
  await expect(user.getByText('Anuncio', { exact: true })).toBeVisible(SLOW);

  await manager.goto('/');
  await manager.getByRole('button', { name: 'Editar evento' }).click(SLOW);
  await manager.getByLabel('Texto del anuncio').fill('La reunión empieza a las 19:00.');
  await manager.getByRole('button', { name: 'Guardar cambios' }).click();
  await user.goto('/');
  await expect(async () => {
    await user.reload();
    await expect(user.getByText('La reunión empieza a las 19:00.')).toBeVisible();
  }).toPass(SLOW);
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

test('territories of the month reach the group and the congregation they were assigned to', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['preachingManager', 'user', 'elder']);
  const manager = await openSession(members.preachingManager, { path: '/preaching/territories/manage' });
  const alerts: string[] = [];
  manager.on('dialog', (dialog) => { alerts.push(dialog.message()); void dialog.accept(); });
  const saved = (text: string, times: number) =>
    expect.poll(() => alerts.filter((message) => message.includes(text)).length, { ...SLOW, message: alerts.join() }).toBe(times);

  for (const number of [1, 2]) {
    await manager.getByLabel('Número', { exact: false }).first().fill(String(number));
    await manager.getByLabel('Descripción', { exact: false }).first().fill(`Zona ${number}`);
    await manager.getByRole('button', { name: 'Guardar territorio' }).click();
    await saved('Territorio guardado correctamente.', number);
  }

  await manager.getByRole('button', { name: 'Grupos', exact: true }).click();
  await manager.getByLabel('Número de grupo').fill('1');
  await manager.getByRole('button', { name: /^Capitán:/ }).click();
  await manager.getByRole('radio', { name: new RegExp(members.user.displayName) }).click();
  await manager.getByRole('button', { name: 'Confirmar selección' }).click();
  await manager.getByRole('button', { name: 'Guardar grupo' }).click();
  await saved('Grupo guardado correctamente.', 1);

  await manager.getByRole('button', { name: 'Asignación mensual' }).click();
  const targets = [['Para toda la congregación', '#1'], ['Grupo 1', '#2']];
  for (const [index, [target, territory]] of targets.entries()) {
    await manager.getByRole('button', { name: `Editar ${target}` }).click();
    await manager.getByRole('button', { name: territory }).click();
    await manager.getByRole('button', { name: 'Guardar cambios' }).click();
    await saved('Asignación mensual guardada.', index + 1);
  }

  const [inGroup, outside] = await Promise.all([
    openSession(members.user, { path: '/preaching/territories', mobile: true }),
    openSession(members.elder, { path: '/preaching/territories', mobile: true }),
  ]);
  for (const page of [inGroup, outside]) await expect(page.getByText('Zona 1')).toBeVisible(SLOW);
  await expect(inGroup.getByText('Zona 2')).toBeVisible(SLOW);
  await expect(outside.getByText('Zona 2')).toHaveCount(0);
  expect(await readCollection(environment, `congregations/${congregationId}/monthlyTerritoryAssignments`)).toHaveLength(1);

  // Corregir el territorio y quitarlo solo del grupo; la congregación conserva el suyo.
  await manager.getByRole('button', { name: 'Territorios', exact: true }).click();
  await manager.getByRole('button', { name: 'Editar Territorio 1' }).click();
  await manager.getByLabel('Descripción', { exact: false }).last().fill('Zona corregida');
  await manager.getByRole('button', { name: 'Guardar cambios' }).click();
  await saved('Territorio guardado correctamente.', 3);
  await manager.goto('/preaching/territories/manage?tab=monthly&target=group_1');
  await manager.getByRole('button', { name: '#2' }).click(SLOW);
  await manager.getByRole('button', { name: 'Guardar cambios' }).click();
  await saved('Asignación mensual guardada.', 3);
  await expect(inGroup.getByText('Zona corregida')).toBeVisible(SLOW);
  await expect(inGroup.getByText('Zona 2')).toHaveCount(0, SLOW);
});

test('changing a part of a published meeting tells who leaves it, and the new person once it is published again', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['admin', 'elder', 'servant', 'user']);
  await seedMeeting(environment, congregationId, 'published');
  const path = `congregations/${congregationId}/meetings/weekend`;
  const sections = (member: Member) => [{
    sectionKey: 'custom', title: 'Encargos', order: 0, isEnabled: true,
    assignments: [{
      assignmentKey: 'part', title: 'Oración final', assignmentScope: 'internal',
      assignees: [{ id: member.uid, assigneeType: 'registeredUser', assigneeUserId: member.uid, assigneeNameSnapshot: member.displayName }],
    }],
  }];
  const assign = (actor: Member, member: Member) => callAs(actor, 'updateMeetingByManager', {
    congregationId, meetingId: 'weekend', scope: 'assignments', meetingData: { sections: sections(member) },
  });
  const publishAgain = () => asServer(environment, (database) => updateDoc(doc(database, path), { publicationStatus: 'published' }));

  await asServer(environment, (database) => updateDoc(doc(database, path), { sections: sections(members.elder) }));
  await expect.poll(() => titlesFor(environment, members.elder), SLOW).toEqual(['Tienes una nueva asignación']);
  await expect.poll(async () => JSON.stringify(await readDocument(environment, path)), SLOW).toContain('publishNotificationSentAt');
  expect(await assign(members.user, members.user)).toMatchObject({ ok: false, status: 'PERMISSION_DENIED' });

  const replaced = await openSession(members.elder, { path: '/notifications', mobile: true });
  succeeded(await assign(members.admin, members.servant));
  await expect(replaced.getByText('Ya no tienes una asignación')).toHaveCount(1, SLOW);
  expect(await noticesFor(environment, members.servant)).toHaveLength(0);

  await publishAgain();
  await expect.poll(() => titlesFor(environment, members.servant), SLOW).toEqual(['Tienes una nueva asignación']);
  expect(await titlesFor(environment, members.elder)).toEqual(['Tienes una nueva asignación', 'Ya no tienes una asignación']);

  const withdrawals = async () => (await titlesFor(environment, members.elder)).filter((title) => title === 'Ya no tienes una asignación').length;
  succeeded(await assign(members.admin, members.elder));
  await publishAgain();
  await expect.poll(async () => JSON.stringify(await readDocument(environment, path)), SLOW).toContain('publishNotificationSentAt');
  succeeded(await assign(members.admin, members.servant));
  await expect.poll(withdrawals, SLOW).toBe(2);
  expect(await noticesFor(environment, members.user)).toHaveLength(0);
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
