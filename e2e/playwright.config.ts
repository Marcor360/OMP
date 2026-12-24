import { defineConfig } from '@playwright/test';

import { LOCAL_ONLY_BROWSER_ARGS, LOCAL_ONLY_PROXY } from './support/emulator-guard';

export default defineConfig({
  testDir: '.',
  globalSetup: './support/emulator-guard.ts',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 2,
  retries: 0,
  // Metro compila el bundle web en la primera peticion (--clear) y el login ya espera hasta 20 s.
  // Con el limite por defecto de 30 s, la primera prueba de cada worker fallaba en arranque en frio.
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:8081',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: LOCAL_ONLY_BROWSER_ARGS } } },
    // Los demás motores comprueban lo que depende del navegador, no cada regla de negocio.
    { name: 'firefox', testMatch: '**/cross-browser.spec.ts', use: { browserName: 'firefox', proxy: LOCAL_ONLY_PROXY } },
    { name: 'webkit', testMatch: '**/cross-browser.spec.ts', use: { browserName: 'webkit', proxy: LOCAL_ONLY_PROXY } },
  ],
  webServer: {
    command: 'npx expo start --web --port 8081 --clear',
    cwd: '..',
    url: 'http://127.0.0.1:8081',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      EXPO_PUBLIC_USE_FIREBASE_EMULATORS: '1',
      EXPO_PUBLIC_FIREBASE_EMULATOR_HOST: '127.0.0.1',
      EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'demo-omp',
      EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
      EXPO_PUBLIC_FIREBASE_API_KEY: 'fake-api-key',
      EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-omp.appspot.com',
      EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '1234567890',
      EXPO_PUBLIC_FIREBASE_APP_ID: '1:1234567890:web:e2e2e2',
    },
  },
});
