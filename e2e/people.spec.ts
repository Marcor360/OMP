import { expect, type Page } from '@playwright/test';
import { doc, setDoc, updateDoc } from 'firebase/firestore';

import { asServer, callAs, login, readDocument, seedMembers, test, type Member } from './fixtures';

const SLOW = { timeout: 20_000 };
const PASSWORD = 'Clave-inicial-2026';

const fillNewUser = async (page: Page, firstName: string, lastName: string) => {
  await page.getByLabel('Primer nombre *').fill(firstName);
  await page.getByLabel('Apellido paterno *').fill(lastName);
  await page.getByPlaceholder('Mínimo 6 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Femenino' }).click();
};

const createFromForm = async (page: Page, firstName: string, lastName: string): Promise<string> => {
  await page.goto('/users/create');
  await fillNewUser(page, firstName, lastName);
  const response = page.waitForResponse((candidate) => candidate.url().endsWith('/createUserByAdmin') && candidate.request().method() === 'POST');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  const body = await (await response).json() as { result?: { uid: string }; error?: { message: string } };
  expect(body.error, 'createUserByAdmin').toBeUndefined();
  return body.result!.uid;
};

const permissionChip = (page: Page, department: string, action: string) =>
  page.getByText(department, { exact: true }).locator('..').getByRole('button', { name: action, exact: true });

const saveUser = async (page: Page) => {
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Usuario actualizado con éxito')).toBeVisible(SLOW);
};

const acceptDialogs = (page: Page) => page.on('dialog', (dialog) => void dialog.accept());

test('admin creates a person in the form and that person enters with the assigned account', async ({ environment, openSession, page: newcomer }) => {
  const { congregationId, members } = await seedMembers(environment, ['admin']);
  const admin = await openSession(members.admin);
  const uid = await createFromForm(admin, 'Nora', 'Nueva');
  await expect(admin.getByText('Nora Nueva')).toBeVisible(SLOW);

  const profile = await readDocument(environment, `users/${uid}`);
  expect(profile).toMatchObject({
    congregationId, role: 'user', isActive: true, status: 'active', displayName: 'Nora Nueva', createdBy: members.admin.uid,
  });
  expect(JSON.stringify(profile)).not.toContain(PASSWORD);

  await login(newcomer, { uid, congregationId, email: profile!.email, password: PASSWORD });
  await expect(newcomer.getByText('Próximas reuniones')).toBeVisible(SLOW);
  await expect(newcomer.getByRole('tab', { name: 'Usuarios' })).toHaveCount(0);
});

test('searching finds a person beyond the first page and opens the profile', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['admin']);
  await asServer(environment, async (database) => {
    // La lista carga 20 por id: "zz" queda siempre en la segunda página.
    const names = [...Array.from({ length: 24 }, (_, index) => `Persona ${index}`), 'José Ángel Núñez'];
    await Promise.all(names.map((displayName, index) => {
      const uid = `${index === 24 ? 'zz' : '00'}-${congregationId}-${index}`;
      return setDoc(doc(database, 'users', uid), {
        congregationId, displayName, email: `${uid}@example.invalid`, role: 'user', isActive: true, status: 'active',
      });
    }));
  });
  const page = await openSession(members.admin, { path: '/users', mobile: true });
  const search = page.getByPlaceholder('Buscar por nombre o correo');

  await search.fill('nunez jose');
  await expect(page.getByText('1 resultado', { exact: true })).toBeVisible(SLOW);
  await expect(page.getByText('Persona 0', { exact: true })).toHaveCount(0);

  await search.fill('nadie así');
  await expect(page.getByText('Sin resultados')).toBeVisible();
  await page.getByRole('button', { name: 'Borrar búsqueda' }).click();
  await expect(page.getByText('Persona 0', { exact: true })).toBeVisible();

  await search.fill('nunez jose');
  await page.getByText('José Ángel Núñez').click();
  await expect(page).toHaveURL(new RegExp(`/users/zz-${congregationId}-24`));
});

test('granting and withdrawing a permission reaches an open session without signing in again', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['admin', 'supervisor']);
  const [admin, supervisor] = await Promise.all([openSession(members.admin), openSession(members.supervisor, { path: '/' })]);
  const usersArea = supervisor.getByTestId('workspace-area:users');
  await expect(supervisor.getByText('Próximas reuniones')).toBeVisible(SLOW);
  await expect(usersArea).toHaveCount(0);

  const toggleUsersView = async () => {
    await admin.goto(`/users/edit/${members.supervisor.uid}`);
    await permissionChip(admin, 'Usuarios', 'Ver').click();
    await saveUser(admin);
  };
  await toggleUsersView();
  await expect(usersArea).toBeVisible(SLOW);
  await usersArea.click();
  await expect(supervisor.getByText('Ada Administra')).toBeVisible(SLOW);

  await toggleUsersView();
  await expect(supervisor.getByText('Ada Administra')).toHaveCount(0, SLOW);
  await supervisor.goto('/users');
  await expect(supervisor.getByText(/permiso|Solo administradores/).first()).toBeVisible(SLOW);
});

test('deactivating closes an open session, blocks the server and can be reversed', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['admin', 'user']);
  const [admin, user] = await Promise.all([openSession(members.admin), openSession(members.user, { path: '/' })]);
  await expect(user.getByText('Próximas reuniones')).toBeVisible(SLOW);
  acceptDialogs(admin);

  await admin.goto(`/users/${members.user.uid}`);
  await admin.getByRole('button', { name: 'Desactivar usuario' }).click();
  await expect(admin.getByRole('button', { name: 'Activar usuario' })).toBeVisible(SLOW);
  await expect(user.getByText('Próximas reuniones')).toHaveCount(0, SLOW);
  await expect(user.getByText('Cuenta desactivada')).toBeVisible(SLOW);
  expect(await readDocument(environment, `users/${members.user.uid}`)).toMatchObject({ isActive: false, status: 'inactive' });
  await expect(callAs(members.user, 'listEventPlanningPeople')).rejects.toThrow('USER_DISABLED');

  await admin.getByRole('button', { name: 'Activar usuario' }).click();
  await expect(admin.getByRole('button', { name: 'Desactivar usuario' })).toBeVisible(SLOW);
  const returning = await openSession(members.user, { path: '/' });
  await expect(returning.getByText('Próximas reuniones')).toBeVisible(SLOW);
});

test('deleting a person removes the profile and the account', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['admin', 'user']);
  const admin = await openSession(members.admin, { path: `/users/${members.user.uid}` });
  acceptDialogs(admin);
  await admin.getByRole('button', { name: 'Eliminar usuario' }).click();
  await expect(admin.getByText('Usuario eliminado con éxito')).toBeVisible(SLOW);
  await expect(admin.getByText(members.user.displayName)).toHaveCount(0);
  expect(await readDocument(environment, `users/${members.user.uid}`)).toBeUndefined();
  await expect(callAs(members.user, 'listEventPlanningPeople')).rejects.toThrow('EMAIL_NOT_FOUND');
});

test('protected and administrator accounts resist deletion and deactivation', async ({ environment }) => {
  const { members } = await seedMembers(environment, ['admin', 'coordinator', 'usersSupervisor']);
  const setPrimary = (member: Member) => asServer(environment, (database) =>
    updateDoc(doc(database, 'users', member.uid), { isPrimaryAdmin: true, protectedFromDeletion: true }));
  await setPrimary(members.admin);

  for (const actor of [members.coordinator, members.usersSupervisor]) {
    for (const action of ['deleteUserByAdmin', 'disableUserByAdmin']) {
      const outcome = await callAs(actor, action, { uid: members.admin.uid });
      expect(outcome.ok, `${actor.displayName} ${action}`).toBe(false);
    }
  }
  const outcome = await callAs(members.usersSupervisor, 'updateUserByAdmin', { uid: members.coordinator.uid, phone: '5550000001' });
  expect(outcome).toMatchObject({ ok: false, status: 'PERMISSION_DENIED' });
  expect(await readDocument(environment, `users/${members.admin.uid}`)).toMatchObject({ isActive: true });
});

test('a supervisor with permission over users creates and edits people without touching roles', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['usersSupervisor', 'user']);
  const page = await openSession(members.usersSupervisor);
  const uid = await createFromForm(page, 'Delia', 'Delegada');
  await expect(page.getByText('Delia Delegada')).toBeVisible(SLOW);
  expect(await readDocument(environment, `users/${uid}`)).toMatchObject({ role: 'user', isActive: true, createdBy: members.usersSupervisor.uid });

  await page.goto(`/users/edit/${members.user.uid}`);
  await page.getByLabel('Teléfono').fill('5551234567');
  await saveUser(page);
  expect(await readDocument(environment, `users/${members.user.uid}`)).toMatchObject({ phone: '5551234567', role: 'user' });
});

test('a general user opens settings and changes their own notices, without congregation data', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['user']);
  const page = await openSession(members.user, { path: '/' });
  await page.getByRole('tab', { name: 'Configuración' }).click();
  await expect(page.getByText('Tema', { exact: true })).toBeVisible(SLOW);
  await expect(page.getByText('Administración', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Plan', { exact: false }).filter({ visible: true })).toHaveCount(0);

  await page.getByRole('switch').last().click();
  await expect.poll(async () => (await readDocument(environment, `users/${members.user.uid}`))?.eventsNotifications, SLOW).toBe(false);
});

const LIMITED_NOTICES = ['Acomodadores, micrófonos y lectores', 'Salidas a discursar', 'Territorios', 'Pagos de OMP Suite'];

for (const { profile, visible, label, field } of [
  { profile: 'user', visible: [], label: 'Reuniones', field: 'platformNotifications' },
  {
    profile: 'preachingManager', visible: ['Acomodadores, micrófonos y lectores', 'Salidas a discursar', 'Territorios'],
    label: 'Territorios', field: 'territoriesNotifications',
  },
  { profile: 'treasurer', visible: ['Pagos de OMP Suite'], label: 'Pagos de OMP Suite', field: 'billingNotifications' },
] as const) {
  test(`${profile} sees only the notices that can reach them and turns one off`, async ({ environment, openSession }) => {
    const { members } = await seedMembers(environment, [profile]);
    const member: Member = members[profile];
    const page = await openSession(member, { path: '/settings' });
    await expect(page.getByText('Eventos de la congregación', { exact: true })).toBeVisible(SLOW);
    for (const notice of LIMITED_NOTICES) {
      await expect(page.getByText(notice, { exact: true })).toHaveCount((visible as readonly string[]).includes(notice) ? 1 : 0);
    }

    await page.getByRole('switch', { name: label, exact: true }).last().click();
    await expect.poll(async () => (await readDocument(environment, `users/${member.uid}`))?.[field], SLOW).toBe(false);
    // Guardar no debe recargar la pantalla ni perder el lugar donde estaba la persona.
    await expect(page.getByText('Verificando acceso', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: label, exact: true }).last()).not.toBeChecked();
  });
}
