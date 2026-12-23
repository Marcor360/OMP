import { useLocalSearchParams } from 'expo-router';

import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const EditCleaningGroupScreen = lazyScreen(
  () => import('@/src/modules/cleaning/screens/EditCleaningGroupScreen').then((module) => module.EditCleaningGroupScreen)
);

export default function CleaningEditPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditCleaningGroupScreen groupId={id ?? ''} />;
}
