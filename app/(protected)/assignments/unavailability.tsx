import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/assignments/screens/UnavailabilityScreen').then((module) => module.UnavailabilityScreen)
);
