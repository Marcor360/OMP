import { CustomProvider } from 'firebase/app-check';

import { createNativeTokenSource } from '@/src/lib/firebase/native-app-check-token';

export const createPlayIntegrityProvider = (): CustomProvider => {
  // Carga diferida: el módulo nativo solo se enlaza en builds con
  // EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE=1 (react-native.config.js).
  const native =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@react-native-firebase/app-check') as typeof import('@react-native-firebase/app-check');
  const nativeProvider = new native.ReactNativeFirebaseAppCheckProvider();
  nativeProvider.configure({ android: { provider: __DEV__ ? 'debug' : 'playIntegrity' } });
  // El SDK JS dirige la renovación; dos temporizadores duplicarían atestaciones.
  const nativeAppCheck = native.initializeAppCheck(undefined, {
    provider: nativeProvider,
    isTokenAutoRefreshEnabled: false,
  });
  return new CustomProvider({
    getToken: createNativeTokenSource((forceRefresh) => native.getToken(nativeAppCheck, forceRefresh)),
  });
};
