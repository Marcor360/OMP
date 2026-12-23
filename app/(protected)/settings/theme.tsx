import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/screens/settings/ThemeSelectorScreen').then((module) => module.ThemeSelectorScreen)
);
