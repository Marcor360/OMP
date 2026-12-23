import { Redirect } from 'expo-router';
import { Platform } from 'react-native';

import { FingerprintAccessScreen } from '@/src/screens/settings/FingerprintAccessScreen';

export default function FingerprintAccessRoute() {
  // En Android e iOS la huella ya desbloquea la app: aquí no hay nada que activar.
  return Platform.OS === 'web' ? <FingerprintAccessScreen /> : <Redirect href="/(protected)/(tabs)/settings" />;
}
