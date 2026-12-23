import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/screens/billing/BillingSuccessScreen').then((module) => module.BillingSuccessScreen)
);
