import { expect, type Page } from '@playwright/test';
import { doc, updateDoc } from 'firebase/firestore';

import { login, test, type AdminScenario } from './fixtures';

// WebAuthn no admite direcciones IP: estas pruebas entran por localhost.
const ORIGIN = 'http://localhost:8081';

/** Autenticador virtual de Chromium: no sustituye la prueba de huella en un equipo real. */
const addVirtualAuthenticator = async (page: Page) => {
  await page.goto(`${ORIGIN}/login`);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
    },
  });
};

const fingerprintLogin = (page: Page) => page.getByRole('button', { name: 'Entrar con huella o rostro' });

const activateFingerprint = async (page: Page, password: string) => {
  await page.getByLabel('Confirma tu contraseña').fill(password);
  await page.getByRole('button', { name: 'Activar en este equipo' }).click();
};

const signOut = async (page: Page) => {
  await page.goto(`${ORIGIN}/profile`);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByText(/^Cerrar sesi[oó]n$/).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/, { timeout: 15_000 });
};

const openFingerprintSettings = async (page: Page, credentials: AdminScenario) => {
  await login(page, credentials, 'es', ORIGIN);
  await page.goto(`${ORIGIN}/settings/fingerprint`);
};

test('a computer without a reader sees that the feature is not available', async ({ page, adminScenario }) => {
  await openFingerprintSettings(page, adminScenario);

  await expect(page.getByText('No cuentas con esta funcionalidad')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('Confirma tu contraseña')).toHaveCount(0);
});

test('a missing server function is not shown as a technical error', async ({ page, adminScenario }) => {
  await addVirtualAuthenticator(page);
  // Una función sin publicar responde 404 sin CORS y el navegador bloquea la solicitud.
  await page.route('**/listPasskeys', (route) => route.abort());
  await openFingerprintSettings(page, adminScenario);

  await expect(page.getByText('Entrar con huella no está disponible por ahora')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/internal|SIS-004/)).toHaveCount(0);
});

test('turns on fingerprint sign-in, uses it and removes it', async ({ page, adminScenario }) => {
  await addVirtualAuthenticator(page);
  await openFingerprintSettings(page, adminScenario);
  await activateFingerprint(page, 'wrong-password');
  await expect(page.getByText('Correo o contraseña incorrectos.')).toBeVisible({ timeout: 15_000 });
  await activateFingerprint(page, adminScenario.password);
  await expect(page.getByText('La huella está activada en este equipo.')).toBeVisible({ timeout: 15_000 });

  await signOut(page);
  await fingerprintLogin(page).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 20_000 });

  await page.goto(`${ORIGIN}/settings/fingerprint`);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: /^Quitar/ }).click();
  await expect(page.getByLabel('Confirma tu contraseña')).toBeVisible({ timeout: 15_000 });
  await signOut(page);
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible({ timeout: 15_000 });
  await expect(fingerprintLogin(page)).toHaveCount(0);
});

test('a deactivated account cannot return with its saved fingerprint', async ({ page, adminScenario, environment }) => {
  await addVirtualAuthenticator(page);
  await openFingerprintSettings(page, adminScenario);
  await activateFingerprint(page, adminScenario.password);
  await expect(page.getByText('La huella está activada en este equipo.')).toBeVisible({ timeout: 15_000 });
  await signOut(page);
  await environment.withSecurityRulesDisabled((context) =>
    updateDoc(doc(context.firestore(), 'users', adminScenario.uid), { isActive: false, status: 'inactive' }));

  await fingerprintLogin(page).click();
  await expect(page.getByText('Tu cuenta está inactiva.')).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});
