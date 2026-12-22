import { Redirect } from 'expo-router';

import { DEFAULT_PROTECTED_ROUTE } from '@/src/utils/navigation/redirect';

/** El dashboard ahora vive en (tabs)/index. Esta ruta redirige. */
export default function DashboardRedirect() {
  return <Redirect href={DEFAULT_PROTECTED_ROUTE} />;
}
