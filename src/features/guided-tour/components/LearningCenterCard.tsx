import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { TourProgressBar } from '@/src/features/guided-tour/components/TourProgressBar';
import { useGuidedTour } from '@/src/features/guided-tour/GuidedTourProvider';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { getOverallProgress, getTourStatus } from '@/src/features/guided-tour/model/tour-progress';
import { useI18n } from '@/src/i18n';
import { useAppColors } from '@/src/styles';

/** Acceso al centro de aprendizaje desde el perfil. */
export function LearningCenterCard() {
  const router = useRouter();
  const colors = useAppColors();
  const { t } = useI18n();
  const { tours, progress } = useGuidedTour();
  const target = useTourTarget('profile.learning');
  const { completed, total, percent } = getOverallProgress(progress, tours);
  const newCount = tours.filter((tour) => getTourStatus(progress, tour) === 'new').length;
  const muted = { color: colors.textMuted };

  return (
    <TouchableOpacity
      {...target}
      accessibilityRole="button"
      accessibilityHint={t('tour.center.cardAction')}
      activeOpacity={0.8}
      onPress={() => router.push('/learning')}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <Ionicons name="compass-outline" size={24} color={colors.primary} />
      <View style={styles.content}>
        <ThemedText style={[styles.title, { color: colors.textPrimary }]}>{t('tour.center.title')}</ThemedText>
        <ThemedText style={[styles.detail, muted]}>{t('tour.center.overall', { completed, total })}</ThemedText>
        <TourProgressBar percent={percent} />
        {newCount > 0 ? (
          <ThemedText style={[styles.detail, styles.highlight, { color: colors.primary }]}>
            {t('tour.center.newCount', { count: newCount })}
          </ThemedText>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, borderWidth: 1 },
  content: { flex: 1, gap: 6 },
  title: { fontSize: 15, fontWeight: '700' },
  detail: { fontSize: 13, lineHeight: 18 },
  highlight: { fontWeight: '700' },
});
