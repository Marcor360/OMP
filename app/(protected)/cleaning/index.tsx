import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const CleaningDashboardScreen = lazyScreen(
  () => import('@/src/modules/cleaning/screens/CleaningDashboardScreen').then((module) => module.CleaningDashboardScreen)
);

export default function CleaningIndexPage() {
  return <CleaningDashboardScreen />;
}
