import { useCallback, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TourCard } from '@/src/features/guided-tour/components/TourCard';
import { useGuidedTour, type ActiveTour } from '@/src/features/guided-tour/GuidedTourProvider';
import { useReduceMotion } from '@/src/features/guided-tour/hooks/use-reduce-motion';
import { useTourControls } from '@/src/features/guided-tour/hooks/use-tour-controls';
import { useTourStepTarget } from '@/src/features/guided-tour/hooks/use-tour-step-target';
import { measureInWindow, type ViewNode } from '@/src/features/guided-tour/hooks/use-tour-target';
import {
  getSpotlight, isVisibleIn, placeTourCard, TOUR_CARD_MAX_WIDTH, TOUR_CARD_MARGIN, type Rect, type Size,
} from '@/src/features/guided-tour/model/tour-layout';
import { useAppColors } from '@/src/styles';

const captureTouches = () => true;

export function TourOverlay({ active }: { active: ActiveTour }) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const { next, previous, exit, skip } = useGuidedTour();
  const { target, reopen } = useTourStepTarget(active.step, reduceMotion);

  const rootRef = useRef<ViewNode>(null);
  const [frame, setFrame] = useState<Rect>({ x: 0, y: 0, width: window.width, height: window.height });
  const [cardSize, setCardSize] = useState<Size | null>(null);

  // La capa puede no empezar en el borde de la ventana (barra de estado, avisos).
  const measureFrame = useCallback(() => {
    if (!rootRef.current) return;
    void measureInWindow(rootRef.current).then((rect) => { if (rect) setFrame(rect); });
  }, []);

  const wasShown = target.status === 'found' || target.status === 'centered';
  const goNext = () => {
    if (target.status !== 'searching') next(wasShown);
  };
  useTourControls({ next: goNext, previous, exit });

  const rect = target.status === 'found'
    ? { ...target.rect, x: target.rect.x - frame.x, y: target.rect.y - frame.y }
    : null;
  const spotlight = rect && isVisibleIn(rect, frame) ? getSpotlight(rect, frame) : null;
  const width = Math.min(TOUR_CARD_MAX_WIDTH, frame.width - insets.left - insets.right - TOUR_CARD_MARGIN * 2);
  const maxHeight = frame.height - insets.top - insets.bottom - TOUR_CARD_MARGIN * 2;
  const position = placeTourCard(spotlight ? rect : null, cardSize ?? { width, height: 0 }, frame, insets);

  return (
    <View
      ref={rootRef}
      onLayout={measureFrame}
      onStartShouldSetResponder={captureTouches}
      style={StyleSheet.absoluteFill}
      testID="tour-overlay"
    >
      <TourSpotlight rect={spotlight} viewport={frame} />
      <TourCard
        active={active}
        status={target.status}
        reduceMotion={reduceMotion}
        onLayout={(size) => setCardSize((current) =>
          current?.width === size.width && current.height === size.height ? current : size)}
        // Hasta conocer su tamaño no se puede colocar: se evita un salto visible.
        style={[position, { width, maxHeight, opacity: cardSize ? 1 : 0 }]}
        onNext={goNext}
        onPrevious={previous}
        onExit={exit}
        onSkip={skip}
        onReopen={reopen}
      />
    </View>
  );
}

/** Oscurece todo menos el elemento, con cuatro bandas alrededor. */
function TourSpotlight({ rect, viewport }: { rect: Rect | null; viewport: Size }) {
  const colors = useAppColors();
  const dim = { backgroundColor: colors.overlay };
  if (!rect) return <View style={[StyleSheet.absoluteFill, dim]} />;

  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  return (
    <>
      <View style={[styles.band, dim, { left: 0, top: 0, width: viewport.width, height: rect.y }]} />
      <View style={[styles.band, dim, { left: 0, top: bottom, width: viewport.width, height: viewport.height - bottom }]} />
      <View style={[styles.band, dim, { left: 0, top: rect.y, width: rect.x, height: rect.height }]} />
      <View style={[styles.band, dim, { left: right, top: rect.y, width: viewport.width - right, height: rect.height }]} />
      <View
        style={[styles.band, styles.ring, {
          left: rect.x, top: rect.y, width: rect.width, height: rect.height, borderColor: colors.primary,
        }]}
        testID="tour-spotlight"
      />
    </>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute' },
  ring: { borderWidth: 3, borderRadius: 4 },
});
