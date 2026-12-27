import { expect, type Page } from '@playwright/test';
import { doc, setDoc, Timestamp, updateDoc } from 'firebase/firestore';

import { asServer, seedMembers, test } from './fixtures';

const SLOW = { timeout: 30_000 };
const NOW = new Date();
const dateKey = (day: number, monthOffset = 0) => {
  const date = new Date(NOW.getFullYear(), NOW.getMonth() + monthOffset, day);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};

/** La hoja queda en el marco oculto después de abrir el diálogo de impresión. */
const printedSheet = async (page: Page): Promise<string> => {
  await page.getByRole('button', { name: 'Imprimir', exact: true }).click();
  const frame = page.locator('#omp-print-frame');
  await expect(frame).toBeAttached(SLOW);
  const sheet = await frame.getAttribute('srcdoc') ?? '';
  await frame.evaluate((element) => element.remove());
  return sheet;
};

test('an admin prints the published lists by months and the groups by people', async ({ environment, openSession }) => {
  test.setTimeout(120_000);
  const { congregationId, members } = await seedMembers(environment, ['admin', 'user']);
  const at = Timestamp.now();
  await asServer(environment, async (database) => {
    const base = `congregations/${congregationId}`;
    const schedule = {
      congregationId, title: 'Lista', startDate: dateKey(1), endDate: dateKey(28, 1), monthIds: [dateKey(1).slice(0, 7)],
      totalMeetings: 2, createdBy: 'seed', updatedBy: 'seed', createdAt: at, updatedAt: at,
    };
    const post = (monthOffset: number, name: string) => ({
      congregationId, meetingDate: dateKey(10, monthOffset), meetingType: 'weekend', roleKey: 'chairman',
      roleLabel: 'Presidente', userId: 'x', userNameSnapshot: name, status: 'scheduled',
      createdBy: 'seed', updatedBy: 'seed', createdAt: at, updatedAt: at,
    });
    await setDoc(doc(database, `${base}/hospitalitySchedules/published`), { ...schedule, status: 'published' });
    await setDoc(doc(database, `${base}/hospitalitySchedules/published/items/a`), { ...post(0, 'Hugo Primero'), scheduleId: 'published' });
    await setDoc(doc(database, `${base}/hospitalitySchedules/published/items/b`), { ...post(1, 'Iván Segundo'), scheduleId: 'published' });
    await setDoc(doc(database, `${base}/hospitalitySchedules/draft`), { ...schedule, status: 'draft' });
    await setDoc(doc(database, `${base}/hospitalitySchedules/draft/items/c`), { ...post(0, 'Borrador Oculto'), scheduleId: 'draft' });
    await setDoc(doc(database, `${base}/cleaningGroups/g1`), {
      congregationId, name: 'Grupo Aurora', description: '', groupType: 'standard', memberIds: [members.user.uid],
      memberCount: 1, isActive: true, createdBy: 'seed', createdAt: at, updatedAt: at,
    });
    await setDoc(doc(database, `${base}/cleaningSchedules/clean`), { ...schedule, status: 'published' });
    await setDoc(doc(database, `${base}/cleaningSchedules/clean/items/a`), {
      congregationId, scheduleId: 'clean', meetingDate: dateKey(10), meetingType: 'weekend', cleaningGroupId: 'g1',
      cleaningGroupName: 'Grupo Aurora', status: 'scheduled', createdBy: 'seed', updatedBy: 'seed', createdAt: at, updatedAt: at,
    });
    await setDoc(doc(database, `${base}/preachingGroups/group_1`), {
      congregationId, name: 'Grupo 1', number: 1, captainUserId: 'x', captainName: 'Julio Capitán', memberIds: ['x', 'y'],
      memberNames: ['Julio Capitán', 'Karla Integrante'], memberCount: 2, isActive: true,
      createdBy: 'seed', updatedBy: 'seed', createdAt: at, updatedAt: at,
    });
  });

  const page = await openSession(members.admin, { path: '/print?list=attendants' });
  await expect(page.getByText('Cuántos meses')).toBeVisible(SLOW);
  const oneMonth = await printedSheet(page);
  expect(oneMonth).toContain('Hugo Primero');
  expect(oneMonth).toContain('Congregación E2E');
  expect(oneMonth).not.toContain('Iván Segundo');

  await page.getByRole('button', { name: '2 meses' }).click();
  const twoMonths = await printedSheet(page);
  expect(twoMonths).toContain('Iván Segundo');
  expect(twoMonths).not.toContain('Borrador Oculto');

  await page.getByRole('button', { name: /Programa de limpieza/ }).click();
  const cleaning = await printedSheet(page);
  expect(cleaning).toContain('Grupo Aurora');
  expect(cleaning).toContain(members.user.displayName);

  await page.getByRole('button', { name: /Grupos de predicación/ }).click();
  await expect(page.getByText('Cuántos meses')).toHaveCount(0);
  const groups = await printedSheet(page);
  expect(groups).toContain('Julio Capitán');
  expect(groups).toContain('Karla Integrante');

  await page.getByRole('button', { name: /Reunión de entre semana/ }).click();
  await page.getByLabel('Hora de inicio (opcional)').fill('7 pm');
  await page.getByRole('button', { name: 'Imprimir', exact: true }).click();
  await expect(page.getByText('Escribe la hora como 19:00.')).toBeVisible(SLOW);
  await page.getByLabel('Hora de inicio (opcional)').fill('19:00');
  await page.getByRole('button', { name: 'Imprimir', exact: true }).click();
  await expect(page.getByText('No hay nada para imprimir')).toBeVisible(SLOW);
});

test('a member cannot open the print screen and a supervisor sees only their list', async ({ environment, openSession }) => {
  test.setTimeout(120_000);
  const { members } = await seedMembers(environment, ['user', 'cleaningUser']);

  const memberPage = await openSession(members.user, { path: '/print?list=cleaning' });
  await expect(memberPage.getByText('Solo puede imprimir quien administra')).toBeVisible(SLOW);

  const cleaningPage = await openSession(members.cleaningUser, { path: '/print?list=attendants' });
  await expect(cleaningPage.getByRole('button', { name: /Programa de limpieza/ })).toBeVisible(SLOW);
  await expect(cleaningPage.getByRole('button', { name: /acomodadores/ })).toHaveCount(0);
});

test('the reading, songs and prayers written in the meeting reach the printed sheet', async ({ environment, openSession }) => {
  test.setTimeout(120_000);
  const { congregationId, members } = await seedMembers(environment, ['meetingsManager', 'user']);
  // El próximo miércoles: día válido entre semana y todavía editable.
  const date = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + (((10 - NOW.getDay()) % 7) || 7));
  const path = `congregations/${congregationId}/meetings/week`;
  await asServer(environment, (database) => setDoc(doc(database, path), {
    congregationId, type: 'midweek', meetingCategory: 'midweek', status: 'scheduled', publicationStatus: 'awaiting_assignments',
    title: 'Entre semana', startDate: date, endDate: date, meetingDate: date, createdAt: date, updatedAt: date, sections: [],
  }));

  const page = await openSession(members.meetingsManager, { path: '/meetings/edit/week' });
  const next = page.getByRole('button', { name: /^Siguiente/ });
  await expect(next).toBeVisible(SLOW);
  await next.click();
  await page.getByLabel('Lectura semanal').fill('Isaías 1, 2');
  await page.getByLabel('Canción intermedia').fill('41');
  await page.getByRole('button', { name: 'Oración inicial: Elegir persona' }).click();
  await page.getByText(members.user.displayName).last().click();
  await expect(page.getByRole('button', { name: `Oración inicial: ${members.user.displayName}` })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page).toHaveURL(/meetings\/manage/, SLOW);

  await asServer(environment, (database) => updateDoc(doc(database, path), { publicationStatus: 'published' }));
  await page.goto('/print?list=midweek');
  if (date.getMonth() !== NOW.getMonth()) await page.getByRole('button', { name: '2 meses' }).click();
  const sheet = await printedSheet(page);
  expect(sheet).toContain('Isaías 1, 2');
  expect(sheet).toContain('Canción 41');
  expect(sheet).toContain(members.user.displayName);
});
