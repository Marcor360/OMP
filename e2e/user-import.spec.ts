import { expect, type Locator, type Page } from '@playwright/test';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { readFile } from 'node:fs/promises';

import { authOrigin, login, projectId, seedActor, test, type AdminScenario } from './fixtures';

const SLOW = { timeout: 30_000 };
const SHEET = 'xl/worksheets/sheet1.xml';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
// Columnas de la plantilla: B estado, C y E nombres, G teléfono, H género, J contraseña.
type Cells = Record<string, string>;

const signIn = async (page: Page, actor: AdminScenario) => {
  await page.addInitScript(() => localStorage.setItem('omp_welcome_notice_dismissed_v1', '1'));
  await login(page, actor);
  await page.goto('/users');
};

const seedAccount = async (localId: string, email: string) => {
  const response = await fetch(`${authOrigin}/identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({ localId, email, password: 'E2e-pass-2026!' }),
  });
  if (!response.ok) throw new Error(`Auth emulator seed failed (${response.status})`);
};

const seedPeople = (environment: RulesTestEnvironment, { congregationId }: AdminScenario) =>
  environment.withSecurityRulesDisabled(async (context) => {
    await Promise.all(['Ana Ruiz', 'Beto Solís', 'Carla Vega'].map(async (displayName, index) => {
      const uid = `${congregationId}-${index}`;
      const email = `${index}@${congregationId}.invalid`;
      await seedAccount(uid, email);
      await setDoc(doc(context.firestore(), 'users', uid), {
        congregationId, displayName, email, role: 'user', isActive: true, status: 'active', phone: '1', gender: 'femenino',
      });
    }));
  });

const readPeople = async (environment: RulesTestEnvironment, congregationId: string) => {
  const people = new Map<string, Record<string, unknown>>();
  await environment.withSecurityRulesDisabled(async (context) => {
    const found = await getDocs(query(collection(context.firestore(), 'users'), where('congregationId', '==', congregationId)));
    found.forEach((person) => { people.set(person.data().displayName, person.data()); });
  });
  return people;
};

const downloadTemplate = async (page: Page, menu: Locator) => {
  await menu.hover();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Descargar plantilla' }).click();
  return new Uint8Array(await readFile(await (await download).path()));
};

const fill = (template: Uint8Array, cells: Cells) => {
  const files = unzipSync(template);
  files[SHEET] = strToU8(Object.entries(cells).reduce((xml, [reference, value]) =>
    xml.replace(new RegExp(`<c r="${reference}" s="(\\d+)"(?:/>| t="inlineStr">.*?</c>)`),
      `<c r="${reference}" s="$1" t="inlineStr"><is><t>${value}</t></is></c>`), strFromU8(files[SHEET])));
  return { name: 'usuarios.xlsx', mimeType: XLSX, buffer: Buffer.from(zipSync(files)) };
};

const upload = async (page: Page, button: string, file: ReturnType<typeof fill>) => {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(file);
};

test('admin downloads, edits and applies the user template', async ({ page, environment, adminScenario }) => {
  test.setTimeout(120_000);
  await seedPeople(environment, adminScenario);
  await signIn(page, adminScenario);
  const menu = page.getByRole('button', { name: 'Carga masiva' });
  await expect(menu).toBeVisible(SLOW);
  const template = await downloadTemplate(page, menu);

  await menu.hover();
  await page.getByRole('menuitem', { name: 'Cargar/Actualizar' }).click();
  // Fila 3: Ana, 4: Beto, 5: Carla, 6: el administrador; 10: vacía.
  const added: Cells = { C10: 'Dina', E10: 'Mora', H10: 'Femenino', J10: 'secreta1' };
  await upload(page, 'Elegir archivo Excel', fill(template, { ...added, C10: 'ana', E10: 'RUIZ' }));
  await expect(page.getByText('Ya existe un usuario llamado Ana Ruiz')).toBeVisible(SLOW);
  await expect(page.getByRole('button', { name: /Aplicar/ })).toHaveCount(0);

  await upload(page, 'Elegir otro archivo', fill(template, { ...added, G3: '555', B4: 'Inactivo', B5: 'Eliminar' }));
  await expect(page.getByText('Teléfono: 1 → 555')).toBeVisible(SLOW);
  await expect(page.getByText('Estado: Activo → Inactivo')).toBeVisible();
  const apply = page.getByRole('button', { name: 'Aplicar 4 cambios' });
  await expect(apply).toBeDisabled();
  await page.getByRole('checkbox').click();
  await apply.click();
  await expect(page.getByText('4 cambios aplicados.')).toBeVisible(SLOW);
  await expect(page.getByText(/Correo: dinamora\d*@/)).toBeVisible();

  const people = await readPeople(environment, adminScenario.congregationId);
  expect([...people.keys()].sort()).toEqual(['Ana Ruiz', 'Beto Solís', 'Dina Mora', 'E2E Admin']);
  expect(people.get('Ana Ruiz')).toMatchObject({ phone: '555', isActive: true });
  expect(people.get('Beto Solís')).toMatchObject({ phone: '1', isActive: false });

  await page.getByRole('button', { name: 'Volver a usuarios' }).click();
  await expect(page.getByText('Dina Mora')).toBeVisible(SLOW);
  await expect(page.getByText('Carla Vega')).toHaveCount(0);
});

test('a supervisor who manages users has no bulk upload', async ({ page, environment }) => {
  const supervisor = await seedActor(environment, 'supervisor', { permissions: { usuarios: { view: true, create: true, manage: true } } });
  await signIn(page, supervisor);
  await expect(page.getByText('Nuevo', { exact: true })).toBeVisible(SLOW);
  await expect(page.getByRole('button', { name: 'Carga masiva' })).toHaveCount(0);
  await page.goto('/users/import');
  await expect(page.getByText('Solo administradores pueden crear, editar o desactivar usuarios.')).toBeVisible(SLOW);
});
