import { expect, type Page } from '@playwright/test';

import { login, test } from './fixtures';

// WebAuthn no admite direcciones IP: esta prueba entra por localhost.
const ORIGIN = 'http://localhost:8081';
const BIOMETRIC_TEXT = /huella|rostro|biométric/i;

const addFingerprintReader = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true },
  });
};

test('the web never offers biometrics, even on a computer with a reader', async ({ page, adminScenario }) => {
  await addFingerprintReader(page);
  await page.goto(`${ORIGIN}/login`);
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(BIOMETRIC_TEXT)).toHaveCount(0);

  await login(page, adminScenario, 'es', ORIGIN);
  await page.goto(`${ORIGIN}/settings`);
  await expect(page.getByText('Idioma', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(BIOMETRIC_TEXT)).toHaveCount(0);
});
