import { Redirect } from 'expo-router';
import { Platform } from 'react-native';

import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const UserImportScreen = lazyScreen(
  () => import('@/src/screens/users/UserImportScreen').then((module) => module.UserImportScreen)
);

/** La carga masiva solo existe en la web. */
export default function UserImportRoute() {
  return Platform.OS === 'web' ? <UserImportScreen /> : <Redirect href="/(protected)/(tabs)/users" />;
}
