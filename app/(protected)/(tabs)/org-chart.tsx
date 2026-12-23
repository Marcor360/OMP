import { lazyScreen } from '@/src/components/navigation/lazy-screen';

export default lazyScreen(
  () => import('@/src/modules/organization/components/OrganizationChart').then((module) => module.OrganizationChart)
);
