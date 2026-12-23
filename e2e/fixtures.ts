import { test as base, expect, type Page } from '@playwright/test';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

export const projectId = 'demo-omp';
export const authOrigin = 'http://127.0.0.1:9099';
export type AdminScenario = {
  uid: string;
  email: string;
  password: string;
  congregationId: string;
};

export const seedActor = async (
  environment: RulesTestEnvironment,
  role: 'admin' | 'supervisor' | 'user' = 'admin',
  profile: Record<string, unknown> = {},
): Promise<AdminScenario> => {
  const suffix = randomUUID();
  const congregationId = `e2e-congregation-${suffix}`;
  const credentials = { email: `e2e-${suffix}@example.invalid`, password: 'E2e-pass-2026!' };
  const response = await fetch(`${authOrigin}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...credentials, returnSecureToken: true }),
  });
  if (!response.ok) throw new Error(`Auth emulator seed failed (${response.status}): ${await response.text()}`);
  const { localId } = await response.json() as { localId: string };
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

export const test = base.extend<{ adminScenario: AdminScenario }, { environment: RulesTestEnvironment }>({
  // Playwright requires a destructured fixture dependency argument.
  // eslint-disable-next-line no-empty-pattern
  environment: [async ({}, provide) => {
    const environment = await initializeTestEnvironment({
      projectId,
      firestore: { host: '127.0.0.1', port: 9085, rules: await readFile('firestore.rules', 'utf8') },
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
