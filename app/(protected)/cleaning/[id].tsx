import { useLocalSearchParams } from 'expo-router';

import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const CleaningGroupDetailScreen = lazyScreen(
  () => import('@/src/modules/cleaning/screens/CleaningGroupDetailScreen').then((module) => module.CleaningGroupDetailScreen)
);

export default function CleaningDetailPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CleaningGroupDetailScreen groupId={id ?? ''} />;
}
