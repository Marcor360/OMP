import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const CreateCleaningGroupScreen = lazyScreen(
  () => import('@/src/modules/cleaning/screens/CreateCleaningGroupScreen').then((module) => module.CreateCleaningGroupScreen)
);

export default function CleaningCreatePage() {
  return <CreateCleaningGroupScreen />;
}
