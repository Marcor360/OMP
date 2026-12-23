import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/assignments/screens/AssignmentsScreen').then((module) => module.AssignmentsScreen)
);
