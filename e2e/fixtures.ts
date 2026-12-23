import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { randomUUID } from 'node:crypto';

import { createAccount, E2E_PASSWORD, type Credentials } from './support/congregation';
import { assertEmulatorTarget, authOrigin, firestoreEmulator, projectId, readRules } from './support/emulator-guard';

export { authOrigin, projectId };
export * from './support/congregation';
export { PROFILES, type MemberProfile, type ProfileName } from './support/profiles';

export type AdminScenario = Credentials;
/** Abre una sesión propia, en un navegador aislado, para cada persona. */
export type OpenSession = (member: Credentials, options?: { mobile?: boolean; path?: string }) => Promise<Page>;

export const seedActor = async (
  environment: RulesTestEnvironment,
  role: 'admin' | 'supervisor' | 'user' = 'admin',
  profile: Record<string, unknown> = {},
): Promise<AdminScenario> => {
  const suffix = randomUUID();
  const congregationId = `e2e-congregation-${suffix}`;
  const credentials = { email: `e2e-${suffix}@example.invalid`, password: E2E_PASSWORD };
  const localId = await createAccount(credentials.email);
  await environment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    await setDoc(doc(database, 'users', localId), {
      uid: localId,
      congregationId,
      role,
      isActive: true,
      status: 'active',
      displayName: role === 'admin' ? 'E2E Admin' : 'E2E Member',
      email: credentials.email,
      serviceAssignments: [],
      permissions: {},
      privileges: {},
      createdAt: new Date(),
      updatedAt: new Date(),
      ...profile,
    });
    await setDoc(doc(database, 'congregations', congregationId), {
      name: 'E2E Congregation',
      isActive: true,
      active: true,
      enabled: true,
      disabled: false,
      deactivated: false,
      accessDisabled: false,
      status: 'active',
      activeUsersLimit: 80,
      plan: { key: 'omp_80', activeUsersLimit: 80 },
      billing: { enabled: false },
    });
  });
  return { ...credentials, congregationId, uid: localId };
};

export const test = base.extend<{ adminScenario: AdminScenario; openSession: OpenSession }, { environment: RulesTestEnvironment }>({
  // Playwright requires a destructured fixture dependency argument.
  // eslint-disable-next-line no-empty-pattern
  environment: [async ({}, provide) => {
    assertEmulatorTarget();
    const environment = await initializeTestEnvironment({
      projectId,
      firestore: { ...firestoreEmulator, rules: await readRules() },
    });
    try {
      await provide(environment);
    } finally {
      await environment.cleanup();
    }
  }, { scope: 'worker' }],
  adminScenario: async ({ environment }, provide) => {
    await provide(await seedActor(environment));
  },
  openSession: async ({ browser }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async (member, { mobile = false, path } = {}) => {
      const context = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 } } : {});
      contexts.push(context);
      const page = await context.newPage();
      await page.addInitScript(() => localStorage.setItem('omp_welcome_notice_dismissed_v1', '1'));
      await login(page, member);
      if (path) await page.goto(path);
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});

export const login = async (page: Page, credentials: AdminScenario, language: 'es' | 'en' = 'es', origin = '') => {
  await page.addInitScript((locale) => {
    localStorage.setItem('@omp/language', locale);
    localStorage.setItem('@omp/language-onboarding-complete', '1');
  }, language);
  await page.goto(`${origin}/login`);
  await page.getByPlaceholder(language === 'es' ? 'tu@email.com' : 'you@example.com').fill(credentials.email);
  await page.getByPlaceholder('********').fill(credentials.password);
  await page.getByRole('button', { name: /iniciar sesión|iniciar sesion|sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 20_000 });
};
