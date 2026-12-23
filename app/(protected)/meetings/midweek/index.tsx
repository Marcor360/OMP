import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/screens/meetings/MidweekMeetingsListScreen').then((module) => module.MidweekMeetingsListScreen)
);
