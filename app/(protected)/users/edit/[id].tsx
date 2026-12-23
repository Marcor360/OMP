import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/screens/users/UserFormScreen').then((module) => module.UserFormScreen)
);
