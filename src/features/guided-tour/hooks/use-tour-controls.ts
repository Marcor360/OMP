import { useEffect, useEffectEvent } from 'react';
import { BackHandler, Platform } from 'react-native';

import { useIsBlockingModalOpen } from '@/src/utils/ui/blocking-modals';

type Controls = { next: () => void; previous: () => void; exit: () => void };

/** Teclado en web y botón atrás en Android. Cede ante avisos con prioridad. */
export function useTourControls({ next, previous, exit }: Controls): void {
  const isBlocked = useIsBlockingModalOpen();

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (isBlocked || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const action = { ArrowRight: next, ArrowLeft: previous, Escape: exit }[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
  const handleBack = useEffectEvent(() => {
    exit();
    return true;
  });

  useEffect(() => {
    if (Platform.OS === 'web') {
      const listener = (event: KeyboardEvent) => handleKey(event);
      document.addEventListener('keydown', listener);
      return () => document.removeEventListener('keydown', listener);
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => handleBack());
    return () => subscription.remove();
  }, []);
}
