import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/cleaning/screens/CleaningScheduleScreen').then((module) => module.CleaningScheduleScreen)
);
