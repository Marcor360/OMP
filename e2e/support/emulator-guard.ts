import { readFile } from 'node:fs/promises';

export const projectId = 'demo-omp';
export const authOrigin = 'http://127.0.0.1:9099';
export const functionsOrigin = `http://127.0.0.1:5001/${projectId}/us-central1`;
export const firestoreEmulator = { host: '127.0.0.1', port: 9085 } as const;

const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/**
 * Chromium solo resuelve direcciones locales. Aunque la app se compilara con la
 * configuración real, el navegador de pruebas no podría llegar a ella.
 */
export const LOCAL_ONLY_BROWSER_ARGS = [
  '--no-proxy-server',
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1',
];

/** Equivalente para Firefox y WebKit: todo lo que no es local va a un proxy que no existe. */
export const LOCAL_ONLY_PROXY = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' };

/** Detiene las pruebas antes de cualquier escritura si el destino no es un emulador local. */
export const assertEmulatorTarget = (env: Record<string, string | undefined> = process.env): void => {
  for (const name of ['GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT', 'EXPO_PUBLIC_FIREBASE_PROJECT_ID']) {
    const value = env[name];
    if (value && value !== projectId) throw new Error(`Pruebas E2E detenidas: ${name} apunta a "${value}", no a "${projectId}".`);
  }
  for (const name of ['FIREBASE_AUTH_EMULATOR_HOST', 'FIRESTORE_EMULATOR_HOST', 'EXPO_PUBLIC_FIREBASE_EMULATOR_HOST']) {
    const value = env[name];
    if (value && !LOOPBACK.test(value)) throw new Error(`Pruebas E2E detenidas: ${name} no es una dirección local.`);
  }
  if (env.OMP_ALLOW_PRODUCTION_DEPLOY || env.OMP_DEPLOY_PROJECT) {
    throw new Error('Pruebas E2E detenidas: la terminal está preparada para desplegar a producción.');
  }
};

const assertAuthEmulatorIsRunning = async (): Promise<void> => {
  const response = await fetch(authOrigin).catch(() => undefined);
  const status = await response?.json().catch(() => undefined) as { authEmulator?: { ready?: boolean } } | undefined;
  if (!status?.authEmulator?.ready) {
    throw new Error('Pruebas E2E detenidas: los emuladores de Firebase no responden. Usa "npm run test:e2e".');
  }
};

/** globalSetup de Playwright. */
export default async function verifyEmulators(): Promise<void> {
  assertEmulatorTarget();
  await assertAuthEmulatorIsRunning();
}

export const readRules = (): Promise<string> => readFile('firestore.rules', 'utf8');
