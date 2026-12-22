import type { ConfigContext, ExpoConfig } from 'expo/config';
import { readFileSync } from 'node:fs';
import baseConfigJson from './app.json';

// app.json conserva el manifiesto base. EAS puede materializar GOOGLE_SERVICES_JSON
// como file environment variable; el archivo nunca se versiona.
// La validación de que exista corresponde al perfil de EAS antes de un release.
const baseConfig = baseConfigJson.expo as ExpoConfig;

const PRODUCTION_FIREBASE_PROJECT_ID = 'ormeprassig-public';
const REQUIRED_FIREBASE_KEYS = [
  'EXPO_PUBLIC_FIREBASE_API_KEY',
  'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'EXPO_PUBLIC_FIREBASE_APP_ID',
] as const;

export function validateEasFirebaseEnvironment(
  env: Record<string, string | undefined>,
  readGoogleServices: (file: string) => string,
): void {
  const profile = env.EAS_BUILD_PROFILE;
  if (profile !== 'preview' && profile !== 'production') return;

  const missing = REQUIRED_FIREBASE_KEYS.filter(key => !env[key]?.trim());
  if (missing.length) {
    throw new Error(`Missing Firebase environment keys for ${profile}: ${missing.join(', ')}`);
  }
  const project = env.EXPO_PUBLIC_FIREBASE_PROJECT_ID!.trim();
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || project.startsWith('demo-')) {
    throw new Error('EAS preview/production requires a real, explicitly configured Firebase project ID.');
  }
  if (env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === '1') {
    throw new Error('EAS preview/production must not use Firebase emulators.');
  }
  if (profile === 'preview' && project === PRODUCTION_FIREBASE_PROJECT_ID) {
    throw new Error('EAS preview must use an isolated Firebase staging project, not production.');
  }
  if (profile === 'production' && project !== PRODUCTION_FIREBASE_PROJECT_ID) {
    throw new Error('EAS production must target the declared production Firebase project.');
  }

  const googleServicesFile = env.GOOGLE_SERVICES_JSON?.trim();
  const isIOS = env.EAS_BUILD_PLATFORM === 'ios';
  if (env.EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE === '1' && !isIOS && !googleServicesFile) {
    throw new Error('Native App Check requires GOOGLE_SERVICES_JSON on Android EAS builds.');
  }
  if (profile === 'production' && !isIOS && !googleServicesFile) {
    throw new Error('GOOGLE_SERVICES_JSON is required for production Android EAS builds.');
  }
  if (!isIOS && googleServicesFile) {
    let projectId: unknown;
    try {
      const parsed = JSON.parse(readGoogleServices(googleServicesFile));
      projectId = parsed?.project_info?.project_id;
    } catch {
      throw new Error('GOOGLE_SERVICES_JSON is unreadable or invalid.');
    }
    if (projectId !== project) {
      throw new Error('GOOGLE_SERVICES_JSON belongs to a different Firebase project.');
    }
  }
}

export default ({ config }: ConfigContext): ExpoConfig => {
  validateEasFirebaseEnvironment(process.env, (file) => readFileSync(file, 'utf8'));
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim();

  return {
    ...baseConfig,
    ...config,
    android: {
      ...baseConfig.android,
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };
};
