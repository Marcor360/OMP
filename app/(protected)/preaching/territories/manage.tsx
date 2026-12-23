import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/screens/preaching/TerritoriesManageScreen').then((module) => module.TerritoriesManageScreen)
);
