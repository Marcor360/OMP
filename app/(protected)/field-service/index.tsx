import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/field-service/screens/FieldServiceScreen').then((module) => module.FieldServiceScreen)
);
