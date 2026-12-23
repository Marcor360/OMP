import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { StatusBadge } from '@/src/components/common/StatusBadge';
import { ThemedText } from '@/src/components/themed-text';
import { TourButton } from '@/src/features/guided-tour/components/TourButton';
import { getStepsToRun, getTourStatus } from '@/src/features/guided-tour/model/tour-progress';
import type { Tour, TourProgress, TourStatus } from '@/src/features/guided-tour/model/tour.types';
import { useI18n } from '@/src/i18n';
import { useAppColors, type AppColors } from '@/src/styles';

const statusColor = (colors: AppColors): Record<TourStatus, string> => ({
  new: colors.primary,
  updated: colors.primary,
  in_progress: colors.warning,
  completed: colors.success,
  pending: colors.textMuted,
  skipped: colors.textMuted,
});

type Props = { tour: Tour; progress: TourProgress; onStart: () => void; onReset: () => void };

export function TourListItem({ tour, progress, onStart, onReset }: Props) {
  const colors = useAppColors();
  const { t, formatDate } = useI18n();
  const status = getTourStatus(progress, tour);
  const record = progress.tours[tour.id];
  const title = t(`tour.tours.${tour.text}.title`);
  const lastStep = tour.steps.find(({ id }) => id === record?.lastStep);
  const muted = { color: colors.textMuted };

  const detail = status === 'completed' && record?.completedAt
    ? t('tour.center.completedOn', { date: formatDate(record.completedAt) })
    : lastStep && (status === 'in_progress' || status === 'skipped')
      ? t('tour.center.lastStep', { step: t(`tour.steps.${lastStep.text}.title`) })
      : t('tour.center.stepCount', { count: getStepsToRun(progress, tour).length });

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      testID={`tour-item:${tour.id}`}
    >
      <View style={styles.heading}>
        <Ionicons name={tour.icon} size={22} color={colors.primary} />
        <View style={styles.text}>
          <ThemedText accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </ThemedText>
          <ThemedText style={[styles.description, { color: colors.textSecondary }]}>
            {t(`tour.tours.${tour.text}.description`)}
          </ThemedText>
          <ThemedText style={[styles.detail, muted]}>{detail}</ThemedText>
        </View>
        <StatusBadge label={t(`tour.status.${status}`)} color={statusColor(colors)[status]} />
      </View>
      <View style={styles.actions}>
        {status === 'in_progress' || status === 'skipped' ? (
          <TourButton
            variant="link"
            label={t('tour.center.reset')}
            accessibilityLabel={`${t('tour.center.reset')}: ${title}`}
            onPress={onReset}
          />
        ) : null}
        <TourButton
          variant={status === 'completed' ? 'secondary' : 'primary'}
          label={t(`tour.action.${status}`)}
          accessibilityLabel={`${t(`tour.action.${status}`)}: ${title}`}
          onPress={onStart}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 14, borderRadius: 12, borderWidth: 1 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 20 },
  detail: { fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
});
