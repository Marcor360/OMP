import { lazyScreen } from '@/src/components/navigation/lazy-screen';

const EventFormScreen = lazyScreen(
  () => import('@/src/modules/events/screens/EventFormScreen').then((module) => module.EventFormScreen)
);

export default function EditEventRoute() {
  return <EventFormScreen mode="edit" />;
}
