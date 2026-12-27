import { expect, type Page } from '@playwright/test';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

import { asMember, callAs, seedMembers, test, type ProfileName } from './fixtures';

const SLOW = { timeout: 20_000 };

/** Pantalla de cada área de Inicio y el control que solo ve quien puede administrarla. */
const SCREENS = {
  meetings: { path: '/meetings/manage', control: 'Nueva reunión entre semana' },
  assignments: { path: '/assignments/create', control: 'Tipo de asignación' },
  hospitalityPlanner: { path: '/assignments/hospitality-microphones', control: 'Cargar y preparar borrador' },
  outgoingTalks: { path: '/assignments/outgoing-talks', control: 'Salidas programadas' },
  cleaning: { path: '/cleaning/schedule', control: 'Cargar reuniones' },
  preaching: { path: '/preaching/manager', control: 'Informes enviados' },
  territories: { path: '/preaching/territories/manage', control: 'Guardar territorio' },
  users: { path: '/users', control: '1 usuario' },
};
type Area = keyof typeof SCREENS;
const ALL_AREAS = Object.keys(SCREENS) as Area[];

const ALLOWED: Partial<Record<ProfileName, Area[]>> = {
  user: [],
  elder: [],
  supervisor: [],
  usersSupervisor: ['users'],
  preachingManager: ['preaching', 'territories'],
  preachingManagerNotElder: ['territories'],
  cleaningManager: ['cleaning'],
  cleaningAssistant: [],
  meetingsManager: ['meetings'],
  talksManager: ['assignments', 'outgoingTalks'],
  hospitalityManager: ['assignments', 'hospitalityPlanner'],
  hospitalityAssistant: ['hospitalityPlanner'],
  treasurer: [],
  coordinatorSupervisor: ['users'],
  admin: ALL_AREAS.filter((area) => area !== 'preaching'),
  coordinator: ALL_AREAS.filter((area) => area !== 'preaching'),
  secretary: ALL_AREAS.filter((area) => area !== 'preaching'),
};

const workspaceArea = (page: Page, area: Area) => page.getByTestId(`workspace-area:${area}`);

for (const [name, areas] of Object.entries(ALLOWED) as [ProfileName, Area[]][]) {
  test(`${name} opens only the areas it manages, from Home and by direct route`, async ({ environment, openSession }) => {
    const { members } = await seedMembers(environment, [name]);
    const page = await openSession(members[name], { path: '/' });
    await expect(page.getByText('Próximas reuniones')).toBeVisible(SLOW);
    for (const area of ALL_AREAS) {
      await expect(workspaceArea(page, area), `${area} en Inicio`).toHaveCount(areas.includes(area) ? 1 : 0);
    }
    for (const area of ALL_AREAS) {
      const { path, control } = SCREENS[area];
      await page.goto(path);
      const opened = page.getByText(control, { exact: true }).first();
      if (areas.includes(area)) {
        await expect(opened, `${path} permitido`).toBeVisible(SLOW);
      } else {
        await expect(page.getByText(/permiso|Acceso denegado|Solo administradores/).first(), `${path} denegado`).toBeVisible(SLOW);
        await expect(opened, `${path} sin controles`).toHaveCount(0);
      }
    }
  });
}

test('two congregations never see or change each other, not even their administrators', async ({ environment }) => {
  const [north, south] = await Promise.all([
    seedMembers(environment, ['admin', 'user'], 'Norte'),
    seedMembers(environment, ['admin', 'user'], 'Sur'),
  ]);
  const northAdmin = asMember(environment, north.members.admin);
  const own = await getDocs(query(collection(northAdmin, 'users'), where('congregationId', '==', north.congregationId)));
  expect(own.size).toBe(2);

  const denied = { code: 'permission-denied' };
  await expect(getDoc(doc(northAdmin, 'users', south.members.user.uid))).rejects.toMatchObject(denied);
  await expect(getDocs(query(collection(northAdmin, 'users'), where('congregationId', '==', south.congregationId)))).rejects.toMatchObject(denied);
  for (const path of ['meetings', 'territories', 'cleaningGroups', 'hospitalitySchedules', 'unavailability', 'departmentAssignments']) {
    await expect(getDocs(collection(northAdmin, `congregations/${south.congregationId}/${path}`)), path).rejects.toMatchObject(denied);
  }

  const intruder = north.members.admin;
  for (const [name, payload] of [
    ['updateUserByAdmin', { uid: south.members.user.uid, phone: '5559999999' }],
    ['disableUserByAdmin', { uid: south.members.user.uid }],
    ['updateUserPasswordByAdmin', { uid: south.members.user.uid, newPassword: 'Otra-clave-2026!' }],
  ] as const) {
    expect(await callAs(intruder, name, payload), name).toMatchObject({ ok: false, status: 'PERMISSION_DENIED' });
  }
});

test('nobody raises their own role, permissions, status or congregation', async ({ environment }) => {
  const { members } = await seedMembers(environment, ['user', 'supervisor', 'usersSupervisor', 'elder']);
  for (const member of Object.values(members)) {
    const own = doc(asMember(environment, member), 'users', member.uid);
    for (const change of [
      { role: 'admin' }, { congregationId: 'otra-congregacion' }, { isPrimaryAdmin: true },
      { permissions: { usuarios: { manage: true } } }, { derivedPermissions: { usuarios: { manage: true } } },
      { serviceAssignmentKeys: ['coordinador:'] }, { privileges: { isElder: true, isMinisterialServant: false }, servicePosition: 'coordinador' },
    ]) {
      await expect(setDoc(own, change, { merge: true }), `${member.displayName}: ${JSON.stringify(change)}`)
        .rejects.toMatchObject({ code: 'permission-denied' });
    }
    expect(await callAs(member, 'updateUserByAdmin', { uid: member.uid, role: 'admin' }))
      .toMatchObject({ ok: false, status: 'PERMISSION_DENIED' });
  }
});

test('an inactive account cannot enter with its correct password', async ({ page, environment }) => {
  const { members } = await seedMembers(environment, ['inactive']);
  await page.addInitScript(() => {
    localStorage.setItem('@omp/language', 'es');
    localStorage.setItem('@omp/language-onboarding-complete', '1');
  });
  await page.goto('/login');
  await page.getByPlaceholder('tu@email.com').fill(members.inactive.email);
  await page.getByPlaceholder('********').fill(members.inactive.password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByText(/inactiv|deshabilitad|desactivad/i).first()).toBeVisible(SLOW);
  await expect(page.getByRole('tab')).toHaveCount(0);
});
