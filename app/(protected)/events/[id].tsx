import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/events/screens/EventDetailScreen').then((module) => module.EventDetailScreen)
);
