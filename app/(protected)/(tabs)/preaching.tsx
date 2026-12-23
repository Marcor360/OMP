import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/screens/preaching/PreachingScreen').then((module) => module.PreachingScreen)
);
