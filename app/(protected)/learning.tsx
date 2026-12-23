import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(() =>
  import('@/src/features/guided-tour/screens/LearningCenterScreen').then((module) => module.LearningCenterScreen)
);
