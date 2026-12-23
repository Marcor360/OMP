import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/features/notifications/screens/NotificationsScreen').then((module) => module.NotificationsScreen)
);
