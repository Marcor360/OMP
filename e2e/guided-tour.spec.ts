import { expect, type Browser, type Page } from '@playwright/test';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

import { login, seedActor, test, type AdminScenario } from './fixtures';

// Los números entre corchetes son los 24 escenarios obligatorios del recorrido
// (docs/guided-tour.md).

type Step = { version: number; ids: string[] };
const INTRO: Step = { version: 1, ids: ['home', 'menu', 'notifications', 'meetings', 'events', 'learning'] };
const SLOW = { timeout: 20_000 };

const invitation = (page: Page) => page.getByTestId('tour-invitation');
const card = (page: Page) => page.getByTestId('tour-card');
const spotlight = (page: Page) => page.getByTestId('tour-spotlight');
const item = (page: Page, tourId: string) => page.getByTestId(`tour-item:${tourId}`);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

const signIn = async (page: Page, actor: AdminScenario, language: 'es' | 'en' = 'es') => {
  await page.addInitScript(() => localStorage.setItem('omp_welcome_notice_dismissed_v1', '1'));
  await login(page, actor, language);
};

const onNewDevice = async (browser: Browser, actor: AdminScenario) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, actor);
  return { page, close: () => context.close() };
};

const startIntro = async (page: Page) => {
  await expect(invitation(page)).toBeVisible(SLOW);
  await button(page, 'Iniciar recorrido').click();
  await expect(card(page)).toContainText('Paso 1 de 6');
};

const openCenter = async (page: Page) => {
  await page.goto('/learning');
  await expect(item(page, 'intro')).toBeVisible(SLOW);
};

/** Avanza cuando el elemento real del paso ya está resaltado. */
const next = async (page: Page, label = 'Siguiente') => {
  await expect(spotlight(page)).toBeVisible(SLOW);
  await button(page, label).click();
};

/** Nombres del árbol de accesibilidad real de Chromium, que respeta `inert`. */
const accessibleNames = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  await session.detach();
  return nodes.filter(({ ignored }) => !ignored).map(({ name }) => name?.value as string | undefined);
};

const progressRef = (uid: string) => ['users', uid, 'learning', 'tours'] as const;

const readProgress = async (environment: RulesTestEnvironment, uid: string) => {
  let data: Record<string, any> | undefined;
  await environment.withSecurityRulesDisabled(async (context) => {
    data = (await getDoc(doc(context.firestore(), ...progressRef(uid)))).data();
  });
  return data;
};

const record = ({ version, ids }: Step, completed = true) => ({
  run: 0,
  version,
  seen: Object.fromEntries(ids.map((id) => [id, 1])),
  lastStep: ids.at(-1) ?? null,
  startedAt: 1,
  completedAt: completed ? 1_760_000_000_000 : null,
  skippedAt: null,
  updatedAt: 1,
});

const seedProgress = (
  environment: RulesTestEnvironment, uid: string, tours: Record<string, object>, known = Object.keys(tours),
) => environment.withSecurityRulesDisabled((context) =>
  setDoc(doc(context.firestore(), ...progressRef(uid)), {
    schemaVersion: 1, invitation: { answer: 'accepted', at: 1, count: 0 }, known, tours, updatedAt: new Date(),
  }));

const updateProfile = (environment: RulesTestEnvironment, uid: string, changes: Record<string, unknown>) =>
  environment.withSecurityRulesDisabled((context) =>
    updateDoc(doc(context.firestore(), 'users', uid), changes));

const GENERAL_IDS = [
  'intro', 'profile', 'meetings', 'assignments', 'availability', 'reports', 'my-territories',
  'notifications', 'organization', 'cleaning',
];

const shownTours = async (page: Page) =>
  (await page.getByTestId(/^tour-item:/).evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('data-testid')?.replace('tour-item:', ''))));

test('[1, 2, 24] invites a person without progress and completes the first tour', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  await signIn(page, member);
  await startIntro(page);

  const titles = ['Tu inicio', 'Menú de navegación', 'Tus avisos', 'Próximas reuniones', 'Eventos', 'Recorrido del sistema'];
  for (const [index, title] of titles.entries()) {
    await expect(card(page).getByRole('heading')).toHaveText(title);
    await expect(card(page)).toContainText(`Paso ${index + 1} de 6 — Primeros pasos`);
    await next(page, index === titles.length - 1 ? 'Finalizar' : 'Siguiente');
  }

  await expect(page.getByTestId('tour-finished')).toContainText('Recorrido completado');
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => (await readProgress(environment, member.uid))?.tours.intro.completedAt, SLOW).toBeTruthy();

  await page.reload();
  await expect(page.getByTestId('tour:home.greeting')).toBeVisible(SLOW);
  await page.waitForTimeout(2_500);
  await expect(invitation(page)).toHaveCount(0);
});

test('[2] highlights the real element without covering it', async ({ page, environment }) => {
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  for (const target of ['home.greeting', 'nav.menu', 'home.notifications']) {
    await expect(spotlight(page)).toBeVisible(SLOW);
    await expect(async () => {
      const [ring, element, tourCard] = await Promise.all([
        spotlight(page).boundingBox(), page.getByTestId(`tour:${target}`).boundingBox(), card(page).boundingBox(),
      ]);
      expect(Math.abs(ring!.x + ring!.width / 2 - (element!.x + element!.width / 2))).toBeLessThan(8);
      expect(Math.abs(ring!.y + ring!.height / 2 - (element!.y + element!.height / 2))).toBeLessThan(8);
      expect(tourCard!.y >= ring!.y + ring!.height || tourCard!.y + tourCard!.height <= ring!.y).toBe(true);
    }).toPass({ timeout: 8_000 });
    await next(page);
  }
});

test('[3] skipping closes the tour and leaves it available', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  await signIn(page, member);
  await startIntro(page);
  await next(page);
  await button(page, 'Omitir recorrido').click();
  await expect(card(page)).toHaveCount(0);
  await openCenter(page);
  await expect(item(page, 'intro')).toContainText('Omitido');
  await expect(item(page, 'intro')).toContainText('Te quedaste en: Menú de navegación');
});

test('[4] "never" stops the invitation on every device', async ({ page, browser, environment }) => {
  const member = await seedActor(environment, 'user');
  await signIn(page, member);
  await expect(invitation(page)).toBeVisible(SLOW);
  await button(page, 'No volver a mostrar esta invitación').click();
  await expect.poll(async () => (await readProgress(environment, member.uid))?.invitation?.answer, SLOW).toBe('never');

  const other = await onNewDevice(browser, member);
  await expect(other.page.getByTestId('tour:home.greeting')).toBeVisible(SLOW);
  await other.page.waitForTimeout(3_000);
  await expect(invitation(other.page)).toHaveCount(0);
  await other.close();
});

test('[5, 6] continues at the exact step on another device', async ({ page, browser, environment }) => {
  const member = await seedActor(environment, 'user');
  await signIn(page, member);
  await startIntro(page);
  await next(page);
  await next(page);
  await expect(card(page)).toContainText('Paso 3 de 6');
  await button(page, 'Salir y continuar después').click();
  await expect.poll(async () => (await readProgress(environment, member.uid))?.tours.intro.lastStep, SLOW)
    .toBe('notifications');

  const other = await onNewDevice(browser, member);
  await openCenter(other.page);
  await expect(item(other.page, 'intro')).toContainText('En progreso');
  await button(other.page, 'Continuar: Primeros pasos').click();
  await expect(card(other.page)).toContainText('Paso 3 de 6');
  await other.close();
});

test('[7] repeats a completed tour and resets it only after confirming', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  await seedProgress(environment, member.uid, { intro: record(INTRO) });
  await signIn(page, member);
  await openCenter(page);
  await expect(item(page, 'intro')).toContainText('Completado');
  await button(page, 'Repetir: Primeros pasos').click();
  await expect(card(page)).toContainText('Paso 1 de 6');
  await button(page, 'Salir y continuar después').click();
  await expect(page).toHaveURL(/\/learning$/);
  await expect(item(page, 'intro')).toContainText('Completado');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await button(page, 'Reiniciar todos los recorridos').click();
  await expect(item(page, 'intro')).toContainText('Completado');
  page.once('dialog', (dialog) => void dialog.accept());
  await button(page, 'Reiniciar todos los recorridos').click();
  await expect(item(page, 'intro')).toContainText('Pendiente');
});

test('[8] combines several responsibilities without repeating tours', async ({ page, environment }) => {
  const supervisor = await seedActor(environment, 'supervisor', {
    serviceAssignments: [
      { position: 'encargado', department: 'limpieza' },
      { position: 'auxiliar', department: 'acomodadores_microfonos' },
    ],
  });
  await signIn(page, supervisor);
  await openCenter(page);
  const ids = await shownTours(page);
  expect(ids).toEqual([...GENERAL_IDS, 'preferences', 'admin-panel', 'planner', 'cleaning-admin']);
});

test('[9, 21] a general user sees only personal tours', async ({ page, environment }) => {
  await signIn(page, await seedActor(environment, 'user'));
  await openCenter(page);
  expect(await shownTours(page)).toEqual(GENERAL_IDS);
  await expect(page.getByText('Según tus funciones')).toHaveCount(0);
});

test('[10] new permissions add tours marked as new and keep the progress', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  await seedProgress(environment, member.uid, { intro: record(INTRO) }, GENERAL_IDS);
  await signIn(page, member);
  await openCenter(page);
  await updateProfile(environment, member.uid, {
    role: 'supervisor', permissions: { reuniones: { view: true, create: true, edit: true } },
  });
  await expect(item(page, 'meetings-admin')).toContainText('Nuevo', SLOW);
  await expect(button(page, 'Conocer: Administrar reuniones')).toBeVisible();
  await expect(item(page, 'intro')).toContainText('Completado');
});

test('[11] losing permissions during a step closes the tour and keeps its history', async ({ page, environment }) => {
  const supervisor = await seedActor(environment, 'supervisor', {
    permissions: { reuniones: { view: true, create: true, edit: true } },
  });
  await seedProgress(environment, supervisor.uid, { intro: record(INTRO) });
  await signIn(page, supervisor);
  await openCenter(page);
  await button(page, /: Administrar reuniones$/).click();
  await next(page);
  await expect(card(page)).toContainText('Paso 2 de 3');

  await updateProfile(environment, supervisor.uid, { permissions: {} });
  await expect(card(page)).toHaveCount(0, SLOW);
  await expect(page.getByText('Tus permisos cambiaron y este recorrido ya no está disponible.')).toBeVisible();
  await openCenter(page);
  await expect(item(page, 'meetings-admin')).toHaveCount(0);
  await expect.poll(async () => (await readProgress(environment, supervisor.uid))?.tours['meetings-admin']?.seen, SLOW)
    .toEqual({ open: 1 });
});

test('[12] changing congregation closes the tour and keeps the progress', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  const { congregationId } = await seedActor(environment, 'user');
  await signIn(page, member);
  await startIntro(page);
  await next(page);
  await updateProfile(environment, member.uid, { congregationId });
  await expect(card(page)).toHaveCount(0, SLOW);
  await openCenter(page);
  await expect(item(page, 'intro')).toContainText('En progreso');
});

test('[13] keeps the progress while offline and sends it when the connection returns', async ({ page, context, environment }) => {
  const member = await seedActor(environment, 'user');
  await signIn(page, member);
  await startIntro(page);
  await context.setOffline(true);
  await next(page);
  await next(page);
  await expect(card(page)).toContainText('Paso 3 de 6');
  await button(page, 'Salir y continuar después').click();
  await context.setOffline(false);
  await expect.poll(async () => (await readProgress(environment, member.uid))?.tours?.intro?.seen, { timeout: 40_000 })
    .toMatchObject({ home: 1, menu: 1 });
});

test('[14] fits a small phone and scrolls to the element', async ({ page, environment }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  for (let step = 1; step <= 6; step += 1) {
    await expect(card(page)).toContainText(`Paso ${step} de 6`);
    await expect(spotlight(page)).toBeVisible(SLOW);
    await expect(async () => {
      const box = (await card(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      expect(box.y + box.height).toBeLessThanOrEqual(568);
    }).toPass({ timeout: 5_000 });
    if (step < 6) await next(page);
  }
});

test('[15] uses the dark theme', async ({ page, environment }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  await expect(spotlight(page)).toBeVisible(SLOW);
  const background = await card(page).evaluate((node) => getComputedStyle(node).backgroundColor);
  const [red] = background.match(/\d+/g)!.map(Number);
  expect(red).toBeLessThan(60);
});

test('[16] works with the keyboard alone and keeps the focus inside', async ({ page, environment }) => {
  await signIn(page, await seedActor(environment, 'user'));
  await expect(invitation(page)).toBeVisible(SLOW);
  await button(page, 'Iniciar recorrido').focus();
  await page.keyboard.press('Enter');
  await expect(card(page)).toBeFocused();
  await expect(spotlight(page)).toBeVisible(SLOW);
  await page.keyboard.press('ArrowRight');
  await expect(card(page)).toContainText('Paso 2 de 6');
  await page.keyboard.press('ArrowLeft');
  await expect(card(page)).toContainText('Paso 1 de 6');
  for (let press = 0; press < 8; press += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => {
      const focused = document.activeElement;
      return focused === document.body || Boolean(focused?.closest('[data-testid="tour-card"]'));
    })).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
});

test('[17] describes each step to a screen reader and hides what is behind', async ({ page, environment }) => {
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  const dialog = page.getByRole('dialog', { name: 'Tu inicio' });
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.locator('[aria-live="polite"]')).toContainText('Aquí ves tu congregación');
  const names = await accessibleNames(page);
  expect(names).toContain('Siguiente');
  expect(names).not.toContain('Notificaciones');
  await expect(button(page, 'Salir y continuar después')).toBeVisible();
  await next(page);
  await expect(page.getByRole('dialog', { name: 'Menú de navegación' })).toBeVisible();
  await button(page, 'Salir y continuar después').click();
  expect(await accessibleNames(page)).toContain('Notificaciones');
});

test('[17] respects the reduced motion preference', async ({ page, environment }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const original = Element.prototype.scrollIntoView;
    (window as any).scrolls = [];
    Element.prototype.scrollIntoView = function scroll(options) {
      (window as any).scrolls.push((options as ScrollIntoViewOptions)?.behavior);
      original.call(this, options);
    };
  });
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  await next(page);
  await expect(spotlight(page)).toBeVisible();
  const behaviors = await page.evaluate(() => (window as any).scrolls as string[]);
  expect(behaviors.length).toBeGreaterThan(0);
  expect(behaviors).not.toContain('smooth');
});

test('[18] explains a missing element and does not count the step as seen', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  await seedProgress(environment, member.uid, { intro: record(INTRO) });
  await page.addInitScript(() => {
    const style = document.createElement('style');
    style.textContent = '[data-testid="tour:meetings.count"] { display: none !important; }';
    document.addEventListener('DOMContentLoaded', () => document.head.append(style));
  });
  await signIn(page, member);
  await openCenter(page);
  await button(page, /: Reuniones$/).click();
  await expect(card(page)).toContainText('no está visible ahora', SLOW);
  await expect(spotlight(page)).toHaveCount(0);
  await button(page, 'Finalizar').click();
  await expect(page.getByTestId('tour-finished')).toContainText('Queda 1 paso por ver');
  await button(page, 'Cerrar').click();
  await expect(item(page, 'meetings')).toContainText('En progreso');
});

test('[19] an app update shows only what changed', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  // Avance de una versión anterior: sin el paso de eventos y con uno que ya no existe.
  await seedProgress(environment, member.uid, {
    intro: record({ version: 1, ids: ['home', 'menu', 'notifications', 'meetings', 'learning', 'retirado'] }),
  });
  await signIn(page, member);
  await openCenter(page);
  await expect(item(page, 'intro')).toContainText('Actualizado');
  await button(page, 'Ver novedades: Primeros pasos').click();
  await expect(card(page)).toContainText('Paso 1 de 1');
  await expect(card(page).getByRole('heading')).toHaveText('Eventos');
  await next(page, 'Finalizar');
  await button(page, 'Cerrar').click();
  await expect(item(page, 'intro')).toContainText('Completado');
});

const assignedTo = (position: 'encargado' | 'auxiliar', departments: string[]) => ({
  serviceAssignments: departments.map((department) => ({ position, department })),
});
const DEPARTMENTS = ['limpieza', 'discursos', 'reuniones', 'predicacion', 'asignaciones', 'acomodadores_microfonos'];

const PEOPLE = [
  { name: 'user', role: 'user', profile: {}, shows: ['Tu teléfono'], hides: ['Lista de usuarios', 'Prepara el borrador', 'Carga masiva'] },
  { name: 'supervisor', role: 'supervisor', profile: {}, shows: ['Tu teléfono'], hides: ['Agregar a una persona', 'Carga masiva'] },
  {
    name: 'supervisor in charge',
    role: 'supervisor',
    profile: assignedTo('encargado', DEPARTMENTS),
    shows: ['Prepara el borrador', 'Guardar y publicar'],
    hides: ['Guardar el borrador', 'Agregar a una persona', 'Carga masiva'],
  },
  {
    name: 'supervisor assistant',
    role: 'supervisor',
    profile: assignedTo('auxiliar', DEPARTMENTS),
    shows: ['Prepara el borrador', 'Guardar el borrador'],
    hides: ['Guardar y publicar', 'Agregar a una persona', 'Carga masiva'],
  },
  {
    name: 'admin',
    role: 'admin',
    profile: {
      privileges: { isElder: true, isRegularPioneer: true },
      serviceAssignments: [{ position: 'coordinador' }, { position: 'encargado', department: 'predicacion' }],
    },
    shows: ['Abrir y editar un perfil', 'Agregar a una persona', 'En qué puede participar', 'Carga masiva', 'Descarga, llena y sube'],
    hides: ['Guardar el borrador'],
  },
] as const;

for (const { name, role, profile, shows, hides } of PEOPLE) {
  test(`[20] completes every tour available to ${name}, finding every element`, async ({ page, environment }) => {
    test.setTimeout(240_000);
    const actor = await seedActor(environment, role, profile);
    await seedProgress(environment, actor.uid, { intro: record(INTRO) });
    await signIn(page, actor);
    await openCenter(page);
    const ids = await shownTours(page);
    if (role === 'admin') expect(ids).toEqual(expect.arrayContaining(['billing', 'preaching-manager', 'hours', 'events', 'users-import']));

    const titles: string[] = [];
    for (const id of ids.slice(1)) {
      await item(page, id!).getByRole('button').last().click();
      await expect(card(page)).toBeVisible();
      while (await card(page).count()) {
        const title = (await card(page).getByRole('heading').textContent())!;
        titles.push(title);
        await expect(spotlight(page), `${id}: ${title}`).toBeVisible(SLOW);
        await card(page).getByRole('button', { name: /^(Siguiente|Finalizar)$/ }).click();
      }
      await expect(page.getByTestId('tour-finished')).toContainText('Recorrido completado');
      await button(page, 'Cerrar').click();
      await expect(item(page, id!)).toContainText('Completado');
    }
    await expect(page.getByText(`${ids.length} de ${ids.length} recorridos completados`).last()).toBeVisible();
    expect(titles).toEqual(expect.arrayContaining([...shows]));
    expect(titles.filter((title) => (hides as readonly string[]).includes(title))).toEqual([]);
  });
}

test('[21] saved progress of a forbidden tour does not reveal it', async ({ page, environment }) => {
  const member = await seedActor(environment, 'user');
  await seedProgress(environment, member.uid, {
    intro: record(INTRO), 'users-admin': record({ version: 1, ids: ['list'] }, false),
  });
  await signIn(page, member);
  await openCenter(page);
  await expect(item(page, 'users-admin')).toHaveCount(0);
  await expect(page.getByText('1 de 10 recorridos completados')).toBeVisible();
});

test('[22] signing out during a tour does not mix accounts', async ({ page, environment }) => {
  const [first, second] = await Promise.all([seedActor(environment, 'user'), seedActor(environment, 'user')]);
  await signIn(page, first);
  await startIntro(page);
  await next(page);
  // La sesión se cierra desde fuera del recorrido (inactividad u otra pestaña).
  await page.evaluate(async () => {
    const databases = await indexedDB.databases();
    await Promise.all(databases.map(({ name }) => new Promise((resolve) => {
      const request = indexedDB.deleteDatabase(name!);
      request.onsuccess = request.onerror = request.onblocked = resolve;
    })));
    Object.keys(localStorage).filter((key) => key.startsWith('firebase:')).forEach((key) => localStorage.removeItem(key));
    sessionStorage.clear();
  });
  await signIn(page, second);
  await expect(invitation(page)).toBeVisible(SLOW);
  await button(page, 'Ahora no').click();
  await openCenter(page);
  await expect(page.getByText('0 de 10 recorridos completados')).toBeVisible();
  await expect(item(page, 'intro')).toContainText('Pendiente');
});

test('[23] joins the progress of two devices used at the same time', async ({ page, browser, environment }) => {
  const member = await seedActor(environment, 'user');
  await seedProgress(environment, member.uid, { intro: record(INTRO) });
  await signIn(page, member);
  const other = await onNewDevice(browser, member);
  await Promise.all([openCenter(page), openCenter(other.page)]);

  const complete = async (device: Page, name: RegExp) => {
    await button(device, name).click();
    await next(device, 'Finalizar');
  };
  await Promise.all([complete(page, /: Reuniones$/), complete(other.page, /: Notificaciones$/)]);
  await expect.poll(async () => {
    const tours = (await readProgress(environment, member.uid))?.tours ?? {};
    return [tours.intro, tours.meetings, tours.notifications].every((tour) => tour?.completedAt);
  }, SLOW).toBe(true);
  await other.close();
});

test('waits for other notices before inviting', async ({ page, environment }) => {
  await login(page, await seedActor(environment, 'user'));
  const dismiss = page.getByRole('button', { name: /entendido|aceptar|cerrar|continuar/i }).first();
  await expect(dismiss).toBeVisible(SLOW);
  await page.waitForTimeout(2_000);
  await expect(invitation(page)).toHaveCount(0);
  await dismiss.click();
  await expect(invitation(page)).toBeVisible(SLOW);
});

test('never runs the action behind the highlighted button', async ({ page, environment }) => {
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  await next(page);
  await next(page);
  await expect(spotlight(page)).toBeVisible(SLOW);
  const box = (await spotlight(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/$/);
  await expect(card(page)).toContainText('Paso 3 de 6');
});

test('offers the tour in English', async ({ page, environment }) => {
  await signIn(page, await seedActor(environment, 'user'), 'en');
  await expect(invitation(page)).toContainText('Welcome to OMP!', SLOW);
  await button(page, 'Start tour').click();
  await expect(card(page)).toContainText('Step 1 of 6 — First steps');
});

test('continues at the same step after a reload and after closing the page', async ({ page, context, environment }) => {
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  await next(page);
  await expect(card(page)).toContainText('Paso 2 de 6');

  await page.reload();
  await expect(page.getByTestId('tour:home.greeting')).toBeVisible(SLOW);
  await expect(invitation(page)).toHaveCount(0);
  await page.close();

  const reopened = await context.newPage();
  await openCenter(reopened);
  await button(reopened, 'Continuar: Primeros pasos').click();
  await expect(card(reopened)).toContainText('Paso 2 de 6');
});

test('keeps working when the device cannot store the progress', async ({ page, browser, environment }) => {
  const member = await seedActor(environment, 'user');
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function store(key: string, value: string) {
      if (key.startsWith('@omp/guided-tour')) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
  });
  await signIn(page, member);
  await startIntro(page);
  await next(page);
  await button(page, 'Salir y continuar después').click();
  await expect.poll(async () => (await readProgress(environment, member.uid))?.tours.intro.lastStep, SLOW).toBe('menu');

  const other = await onNewDevice(browser, member);
  await openCenter(other.page);
  await expect(item(other.page, 'intro')).toContainText('En progreso');
  await other.close();
});

test('changes language between steps without losing the place', async ({ page, environment }) => {
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  await next(page);
  await button(page, 'Salir y continuar después').click();

  await page.goto('/settings/language');
  await page.getByText('English', { exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Language', exact: true })).toBeVisible(SLOW);
  // `login` vuelve a poner español en cada carga; aquí debe quedar lo elegido.
  await page.addInitScript(() => localStorage.setItem('@omp/language', 'en'));
  await page.goto('/profile');
  await page.getByTestId('tour:profile.learning').click();
  await button(page, /^Continue: /).click();
  await expect(card(page)).toContainText('Step 2 of 6');
});

test('fits the screen in Arabic with the English fallback', async ({ page, environment }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await signIn(page, await seedActor(environment, 'user'));
  await page.evaluate(() => localStorage.setItem('@omp/language', 'ar'));
  await page.addInitScript(() => localStorage.setItem('@omp/language', 'ar'));
  await page.reload();
  await expect(invitation(page)).toBeVisible(SLOW);
  await button(page, 'Start tour').click();
  await expect(spotlight(page)).toBeVisible(SLOW);
  const box = (await card(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.y + box.height).toBeLessThanOrEqual(568);
});

test('follows the element when the device is rotated', async ({ page, environment }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, await seedActor(environment, 'user'));
  await startIntro(page);
  await next(page);
  await expect(spotlight(page)).toBeVisible(SLOW);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(async () => {
    const target = (await page.getByTestId('tour:nav.menu').filter({ visible: true }).boundingBox())!;
    const ring = (await spotlight(page).boundingBox())!;
    const box = (await card(page).boundingBox())!;
    expect(Math.abs(ring.x + ring.width / 2 - (target.x + target.width / 2))).toBeLessThan(12);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(390);
  }).toPass(SLOW);
});
