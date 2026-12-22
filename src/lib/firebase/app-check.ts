import type { FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheckOptions,
} from 'firebase/app-check';
import { Platform } from 'react-native';

import { resolveAppCheckSetup, type AppCheckSetup } from '@/src/lib/firebase/app-check-config';
import { createPlayIntegrityProvider } from '@/src/lib/firebase/play-integrity-provider';

// Expo solo reemplaza EXPO_PUBLIC_* cuando el acceso es literal.
const setup = resolveAppCheckSetup(Platform.OS, {
  recaptchaEnterpriseSiteKey: process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_RECAPTCHA_ENTERPRISE_SITE_KEY,
  recaptchaV3SiteKey: process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY,
  nativeEnabled: process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE,
});

const createProvider = (active: Exclude<AppCheckSetup, { kind: 'disabled' }>): AppCheckOptions['provider'] => {
  switch (active.kind) {
    case 'recaptcha-enterprise':
      return new ReCaptchaEnterpriseProvider(active.siteKey);
    case 'recaptcha-v3':
      return new ReCaptchaV3Provider(active.siteKey);
    case 'play-integrity':
      return createPlayIntegrityProvider();
  }
};

/**
 * Debe llamarse antes de crear Auth, Firestore y Functions: las peticiones
 * anteriores a la inicialización salen sin token y fallarían con enforcement.
 * Un fallo nunca bloquea el arranque; el enforcement se decide en el servidor.
 */
export const startAppCheck = (app: FirebaseApp): void => {
  if (setup.kind === 'disabled') return;
  if (Platform.OS === 'web' && typeof window === 'undefined') return;

  try {
    if (__DEV__ && Platform.OS === 'web') {
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    initializeAppCheck(app, { provider: createProvider(setup), isTokenAutoRefreshEnabled: true });
  } catch (error) {
    console.warn('[firebase] App Check no se pudo iniciar.', error);
  }
};
