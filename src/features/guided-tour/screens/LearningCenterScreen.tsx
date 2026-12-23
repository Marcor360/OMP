import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadingState } from '@/src/components/common/LoadingState';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { TourButton } from '@/src/features/guided-tour/components/TourButton';
import { TourListItem } from '@/src/features/guided-tour/components/TourListItem';
import { TourProgressBar } from '@/src/features/guided-tour/components/TourProgressBar';
import { useGuidedTour } from '@/src/features/guided-tour/GuidedTourProvider';
import { getOverallProgress } from '@/src/features/guided-tour/model/tour-progress';
import type { Tour, TourAudience } from '@/src/features/guided-tour/model/tour.types';
import { useI18n } from '@/src/i18n';
import { useAppColors } from '@/src/styles';
import { confirmAlert } from '@/src/utils/ui/alerts';

const AUDIENCES: readonly TourAudience[] = ['general', 'management'];

/** Centro "Recorrido del sistema": avance y recorridos disponibles. */
export function LearningCenterScreen() {
  const colors = useAppColors();
  const { t } = useI18n();
  const { tours, progress, isLoaded, hasPendingChanges, start, reset, refresh } = useGuidedTour();
  const muted = { color: colors.textMuted };

  useEffect(() => { refresh(); }, [refresh]);

  if (!isLoaded) return <LoadingState message={t('tour.center.loading')} />;

  const { completed, total, percent } = getOverallProgress(progress, tours);
  const hasProgress = tours.some(({ id }) => progress.tours[id]?.startedAt);

  const confirmReset = async (tour?: Tour) => {
    const confirmed = await confirmAlert({
      title: t(tour ? 'tour.center.resetTitle' : 'tour.center.resetAll'),
      message: tour
        ? t('tour.center.resetMessage', { tour: t(`tour.tours.${tour.text}.title`) })
        : t('tour.center.resetAllMessage'),
      confirmLabel: t('tour.center.resetConfirm'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (confirmed) reset(tour?.id);
  };

  return (
    <ScreenContainer contentStyle={styles.content}>
      <PageHeader
        title={t('tour.center.title')}
        subtitle={t('tour.center.subtitle')}
        showBack
        fallbackRoute="/(protected)/(tabs)/profile"
        style={styles.header}
      />

      <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <ThemedText style={[styles.overall, { color: colors.textPrimary }]}>
          {t('tour.center.overall', { completed, total })}
        </ThemedText>
        <TourProgressBar percent={percent} />
        <ThemedText accessibilityLiveRegion="polite" style={[styles.sync, muted]}>
          {t(hasPendingChanges ? 'tour.center.pendingSync' : 'tour.center.synced')}
        </ThemedText>
      </View>

      {AUDIENCES.map((audience) => {
        const group = tours.filter((tour) => tour.audience === audience);
        return group.length ? (
          <View key={audience} style={styles.group}>
            <ThemedText accessibilityRole="header" style={[styles.groupTitle, muted]}>
              {t(`tour.center.${audience}`)}
            </ThemedText>
            {group.map((tour) => (
              <TourListItem
                key={tour.id}
                tour={tour}
                progress={progress}
                onStart={() => start(tour.id)}
                onReset={() => void confirmReset(tour)}
              />
            ))}
          </View>
        ) : null;
      })}

      {hasProgress ? (
        <TourButton variant="secondary" label={t('tour.center.resetAll')} onPress={() => void confirmReset()} />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 16, paddingBottom: 32 },
  header: { paddingHorizontal: 0 },
  summary: { gap: 10, padding: 14, borderRadius: 12, borderWidth: 1 },
  overall: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  sync: { fontSize: 13, lineHeight: 18 },
  group: { gap: 10 },
  groupTitle: { fontSize: 13, lineHeight: 18, fontWeight: '800' },
});
