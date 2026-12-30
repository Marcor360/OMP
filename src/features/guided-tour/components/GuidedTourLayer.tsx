import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { TourFinishedDialog } from '@/src/features/guided-tour/components/TourFinishedDialog';
import { TourInvitation } from '@/src/features/guided-tour/components/TourInvitation';
import { TourOverlay } from '@/src/features/guided-tour/components/TourOverlay';
import { useGuidedTour } from '@/src/features/guided-tour/GuidedTourProvider';
import type { ViewNode } from '@/src/features/guided-tour/hooks/use-tour-target';

/**
 * Coloca el recorrido sobre la aplicación. Mientras está activo, lo que queda
 * detrás no recibe toques, teclado ni lector de pantalla: ningún paso puede
 * ejecutar una acción real.
 */
export function GuidedTourLayer({ children }: { children: ReactNode }) {
  const { active } = useGuidedTour();
  const contentRef = useRef<ViewNode>(null);
  const isActive = active !== null;

  useEffect(() => {
    if (Platform.OS !== 'web' || !isActive) return;
    const content = contentRef.current as unknown as HTMLElement | null;
    if (!content) return;
    const focused = document.activeElement as HTMLElement | null;
    content.inert = true;
    return () => {
      content.inert = false;
      focused?.focus?.();
    };
  }, [isActive]);

  return (
    <View style={styles.root}>
      <View
        ref={contentRef}
        accessibilityElementsHidden={isActive}
        importantForAccessibility={isActive ? 'no-hide-descendants' : 'auto'}
        style={styles.root}
      >
        {children}
      </View>
      {active ? <TourOverlay active={active} /> : null}
      <TourInvitation />
      <TourFinishedDialog />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, minHeight: 0 } });
