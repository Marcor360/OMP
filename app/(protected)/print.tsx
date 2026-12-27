import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/printing/screens/PrintListsScreen').then((module) => module.PrintListsScreen)
);
