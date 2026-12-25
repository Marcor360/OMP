import { expect, type Page } from '@playwright/test';

import { login, seedMembers, test } from './fixtures';

/** Lo imprescindible, igual en Chromium, Firefox y WebKit. */
const SLOW = { timeout: 20_000 };
const PHONE = { width: 390, height: 844 };
const DATE_BUTTON = /^Fecha \*/;

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).first();

/**
 * Al salir de una página, WebKit informa como error las solicitudes que esa salida interrumpe: la escucha de
 * Firestore y `/symbolicate`, con la que el servidor de desarrollo traduce los avisos de consola.
 */
const INTERRUPTED_REQUEST =
  /(\.Firestore\/Listen\/channel\?.*|:8081\/symbolicate) due to access control checks\.$/;

const watchCrashes = (page: Page): string[] => {
  const crashes: string[] = [];
  page.on('pageerror', ({ message }) => {
    if (!INTERRUPTED_REQUEST.test(message)) crashes.push(message);
  });
  return crashes;
};

test('a direct route survives a reload and the way back returns to the app', async ({ page, adminScenario }) => {
  const crashes = watchCrashes(page);
  await login(page, adminScenario);
  await page.goto('/users');
  await expect(heading(page, 'Usuarios')).toBeVisible(SLOW);
  await page.reload();
  await expect(heading(page, 'Usuarios')).toBeVisible(SLOW);
  await expect(page).toHaveURL(/\/users$/);

  await page.getByRole('button', { name: 'Volver' }).first().click();
  await expect(page.getByText('Próximas reuniones')).toBeVisible(SLOW);
  expect(crashes).toEqual([]);
});

test('the login works with the keyboard alone', async ({ page, adminScenario }) => {
  await page.addInitScript(() => {
    localStorage.setItem('@omp/language', 'es');
    localStorage.setItem('@omp/language-onboarding-complete', '1');
  });
  await page.goto('/login');
  await page.getByPlaceholder('tu@email.com').focus();
  await page.keyboard.type(adminScenario.email);
  await page.keyboard.press('Tab');
  await expect(page.getByPlaceholder('********')).toBeFocused();
  await page.keyboard.type(adminScenario.password);
  await page.keyboard.press('Enter');
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, SLOW);
});

test('a dialog opens, closes and gives the focus back with the keyboard', async ({ page, adminScenario }) => {
  await login(page, adminScenario);
  await page.goto('/assignments/outgoing-talks');
  const date = page.getByRole('button', { name: DATE_BUTTON });
  await expect(date).toBeVisible(SLOW);
  await date.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(date).toBeFocused();
});

test('a member without permission keeps the title and the way back', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['user']);
  const page = await openSession(members.user, { mobile: true });
  for (const [path, title] of [['/users', 'Usuarios'], ['/users/create', 'Nuevo usuario'], ['/billing', 'Facturación']]) {
    await page.goto(path);
    await expect(page.getByText('Acceso denegado'), path).toBeVisible(SLOW);
    await expect(heading(page, title), path).toBeVisible();
    await expect(page.getByRole('button', { name: 'Volver' }).first(), path).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' }), path).toHaveCount(0);
  }
});

test('the main screens fit a phone without sideways scrolling', async ({ page, adminScenario }) => {
  const crashes = watchCrashes(page);
  await page.setViewportSize(PHONE);
  await login(page, adminScenario);
  for (const path of ['/', '/meetings', '/assignments', '/cleaning', '/users', '/settings']) {
    await page.goto(path);
    await expect(page.getByRole('heading').first(), path).toBeVisible(SLOW);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(PHONE.width);
  }
  expect(crashes).toEqual([]);
});

test('the notice appears without connection and leaves when it returns', async ({ page, context, adminScenario }) => {
  await login(page, adminScenario);
  await expect(page.getByText('Próximas reuniones')).toBeVisible(SLOW);
  await context.setOffline(true);
  await expect(page.getByText('Sin conexión a internet')).toBeVisible();
  await expect(page.getByText('Próximas reuniones')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('Sin conexión a internet')).toHaveCount(0);
});
