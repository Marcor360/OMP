import { expect } from '@playwright/test';

import { test } from './fixtures';
import { assertEmulatorTarget } from './support/emulator-guard';

test('the suite refuses any target other than the local emulators', () => {
  expect(() => assertEmulatorTarget({ GCLOUD_PROJECT: 'demo-omp', FIRESTORE_EMULATOR_HOST: '127.0.0.1:9085' })).not.toThrow();
  for (const env of [
    { GCLOUD_PROJECT: 'proyecto-real' },
    { EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'proyecto-real' },
    { FIRESTORE_EMULATOR_HOST: 'firestore.googleapis.com' },
    { FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1.example.invalid:9099' },
    { OMP_ALLOW_PRODUCTION_DEPLOY: '1' },
  ]) {
    expect(() => assertEmulatorTarget(env), JSON.stringify(env)).toThrow('Pruebas E2E detenidas');
  }
});

test('the test browser cannot reach the real Firebase', async ({ page }) => {
  await expect(page.goto('https://firestore.googleapis.com')).rejects.toThrow('ERR_NAME_NOT_RESOLVED');
});
