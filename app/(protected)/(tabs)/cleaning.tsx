import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const CleaningDashboardScreen = lazyScreen(
  () => import('@/src/modules/cleaning/screens/CleaningDashboardScreen').then((module) => module.CleaningDashboardScreen)
);

/**
 * Tab de Limpieza — Punto de entrada desde la barra de navegación inferior.
 * La pantalla completa de gestión de grupos vive en CleaningDashboardScreen.
 */
export default function CleaningTab() {
  return <CleaningDashboardScreen />;
}
