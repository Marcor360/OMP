import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/assignments/screens/OutgoingTalksScreen').then((module) => module.OutgoingTalksScreen)
);
