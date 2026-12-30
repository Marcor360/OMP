import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Platform, ScrollView, StyleSheet, TouchableOpacity, View,
  type StyleProp, type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { TourButton } from '@/src/features/guided-tour/components/TourButton';
import { TourProgressBar } from '@/src/features/guided-tour/components/TourProgressBar';
import type { ActiveTour } from '@/src/features/guided-tour/GuidedTourProvider';
import type { StepTarget } from '@/src/features/guided-tour/hooks/use-tour-step-target';
import type { ViewNode } from '@/src/features/guided-tour/hooks/use-tour-target';
import type { Size } from '@/src/features/guided-tour/model/tour-layout';
import { useI18n, type AppTranslationKey } from '@/src/i18n';
import { useAppColors } from '@/src/styles';

const FADE_MS = 180;

const STATUS_NOTE: Partial<Record<StepTarget['status'], AppTranslationKey>> = {
  searching: 'tour.searching',
  missing: 'tour.missing',
  away: 'tour.away',
};

type Props = {
  active: ActiveTour;
  status: StepTarget['status'];
  reduceMotion: boolean;
  style: StyleProp<ViewStyle>;
  onLayout: (size: Size) => void;
  onNext: () => void;
  onPrevious: () => void;
  onExit: () => void;
  onSkip: () => void;
  onReopen: () => void;
};

export function TourCard(props: Props) {
  const { active: { tour, steps, step, index }, status } = props;
  const colors = useAppColors();
  const { t } = useI18n();
  const cardRef = useRef<ViewNode>(null);
  const opacity = useStepFade(step.id, props.reduceMotion);
  useStepFocus(cardRef, step.id);

  const title = t(`tour.steps.${step.text}.title`);
  const note = STATUS_NOTE[status];
  const isLast = index === steps.length - 1;
  const muted = { color: colors.textMuted };

  return (
    <View
      ref={cardRef}
      accessibilityViewIsModal
      aria-label={title}
      aria-modal
      onLayout={({ nativeEvent: { layout } }) => props.onLayout({ width: layout.width, height: layout.height })}
      role="dialog"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, props.style]}
      tabIndex={-1}
      testID="tour-card"
    >
      <View style={styles.header}>
        <ThemedText style={[styles.progress, muted]}>
          {t('tour.progressLabel', {
            current: index + 1, total: steps.length, tour: t(`tour.tours.${tour.text}.title`),
          })}
        </ThemedText>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('tour.exit')}
          onPress={props.onExit}
          style={styles.close}
        >
          <Ionicons name="close" size={22} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
      <TourProgressBar percent={((index + 1) / steps.length) * 100} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <Animated.View accessibilityLiveRegion="polite" style={[styles.text, { opacity }]}>
          <ThemedText accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </ThemedText>
          <ThemedText style={[styles.message, { color: colors.textSecondary }]}>
            {t(`tour.steps.${step.text}.body`)}
          </ThemedText>
          {note ? <ThemedText style={[styles.note, muted]}>{t(note)}</ThemedText> : null}
        </Animated.View>
      </ScrollView>

      <View style={styles.actions}>
        {index > 0 ? (
          <View style={styles.action}>
            <TourButton variant="secondary" label={t('tour.previous')} onPress={props.onPrevious} />
          </View>
        ) : null}
        <View style={styles.action}>
          {status === 'away'
            ? <TourButton label={t('tour.reopen')} onPress={props.onReopen} />
            : <TourButton label={t(isLast ? 'tour.finish' : 'tour.next')} onPress={props.onNext} />}
        </View>
      </View>
      <TourButton variant="link" label={t('tour.skip')} onPress={props.onSkip} />
      {Platform.OS === 'web' ? (
        <ThemedText style={styles.visuallyHidden}>{t('tour.keyboardHint')}</ThemedText>
      ) : null}
    </View>
  );
}

function useStepFade(stepId: string, reduceMotion: boolean): Animated.Value {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    opacity.setValue(0);
    const animation = Animated.timing(opacity, {
      toValue: 1, duration: FADE_MS, useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduceMotion, stepId]);

  return opacity;
}

/**
 * Lleva el foco a la tarjeta al abrirla y en cada paso. En web se respeta el
 * botón que la persona está usando: la región activa ya anuncia el cambio.
 */
function useStepFocus(cardRef: React.RefObject<ViewNode | null>, stepId: string): void {
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    if (Platform.OS !== 'web') {
      AccessibilityInfo.sendAccessibilityEvent(card, 'focus');
      return;
    }
    const element = card as unknown as HTMLElement;
    if (!element.contains(document.activeElement)) element.focus({ preventScroll: true });
  }, [cardRef, stepId]);
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    gap: 10,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progress: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  close: { width: 44, height: 44, margin: -10, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingVertical: 2 },
  text: { gap: 6 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '800' },
  message: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
  visuallyHidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
