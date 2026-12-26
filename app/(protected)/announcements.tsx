import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/announcements/screens/AnnouncementsScreen').then((module) => module.AnnouncementsScreen)
);
