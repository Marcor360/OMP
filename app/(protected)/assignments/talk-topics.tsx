import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/assignments/screens/TalkTopicsScreen').then((module) => module.TalkTopicsScreen)
);
