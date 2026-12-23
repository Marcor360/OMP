import { Redirect } from 'expo-router';
import { Platform } from 'react-native';

import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const FingerprintAccessScreen = lazyScreen(
  () => import('@/src/screens/settings/FingerprintAccessScreen').then((module) => module.FingerprintAccessScreen)
);

export default function FingerprintAccessRoute() {
  // En Android e iOS la huella ya desbloquea la app: aquí no hay nada que activar.
  return Platform.OS === 'web' ? <FingerprintAccessScreen /> : <Redirect href="/(protected)/(tabs)/settings" />;
}
