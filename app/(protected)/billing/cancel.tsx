import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/screens/billing/BillingCancelScreen').then((module) => module.BillingCancelScreen)
);
