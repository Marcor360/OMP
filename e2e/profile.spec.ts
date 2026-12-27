import { expect, type Page } from '@playwright/test';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';

import { login, seedActor, test } from './fixtures';

const SLOW = { timeout: 20_000 };
const phoneRow = (page: Page) => page.getByTestId('tour:profile.phone');
const phoneInput = (page: Page) => page.getByRole('textbox', { name: 'Teléfono' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

const readUser = async (environment: RulesTestEnvironment, uid: string) => {
  let data: Record<string, unknown> | undefined;
  await environment.withSecurityRulesDisabled(async (context) => {
    data = (await getDoc(doc(context.firestore(), 'users', uid))).data();
  });
  return data!;
};

for (const role of ['user', 'supervisor', 'admin'] as const) {
  test(`${role} corrects and removes their own phone without touching anything else`, async ({ page, environment }) => {
    const actor = await seedActor(environment, role, { phone: '5500000000', updatedByName: 'Otra persona' });
    const { phone: _phone, updatedAt: _at, updatedByName: _name, ...before } = await readUser(environment, actor.uid);
    await login(page, actor);
    await page.goto('/profile');
    await expect(phoneRow(page)).toContainText('5500000000', SLOW);

    await button(page, 'Editar teléfono').click();
    await phoneInput(page).fill('  +52  55 1234-5678 ');
    await button(page, 'Guardar').click();
    await expect(phoneRow(page)).toContainText('+52 55 1234-5678', SLOW);
    const saved = await readUser(environment, actor.uid);
    expect(saved).toMatchObject({ ...before, phone: '+52 55 1234-5678', updatedBy: actor.uid });
    expect(saved).not.toHaveProperty('updatedByName');

    await page.reload();
    await expect(phoneRow(page)).toContainText('+52 55 1234-5678', SLOW);
    await button(page, 'Editar teléfono').click();
    await phoneInput(page).fill('');
    await button(page, 'Guardar').click();
    await expect(phoneRow(page)).toContainText('--', SLOW);
    expect(await readUser(environment, actor.uid)).not.toHaveProperty('phone');
  });
}

test('explains an invalid phone and keeps the previous one', async ({ page, environment }) => {
  const actor = await seedActor(environment, 'user', { phone: '5500000000' });
  await login(page, actor);
  await page.goto('/profile');
  await button(page, 'Editar teléfono').click(SLOW);
  await phoneInput(page).fill('123');
  await button(page, 'Guardar').click();
  await expect(phoneRow(page).getByRole('alert')).toContainText('de 7 a 15 dígitos');
  await button(page, 'Cancelar').click();
  await expect(phoneRow(page)).toContainText('5500000000');
  expect((await readUser(environment, actor.uid)).phone).toBe('5500000000');
});

test('says that the phone was not saved without connection and keeps it to retry', async ({ page, context, environment }) => {
  const actor = await seedActor(environment, 'user', { phone: '5500000000' });
  await login(page, actor);
  await page.goto('/profile');
  await button(page, 'Editar teléfono').click(SLOW);
  await phoneInput(page).fill('5511111111');
  await context.setOffline(true);
  await button(page, 'Guardar').click();
  await expect(phoneRow(page).getByRole('alert')).toBeVisible(SLOW);
  await expect(phoneInput(page)).toHaveValue('5511111111');

  await context.setOffline(false);
  await button(page, 'Guardar').click();
  await expect(phoneRow(page)).toContainText('5511111111', SLOW);
});
