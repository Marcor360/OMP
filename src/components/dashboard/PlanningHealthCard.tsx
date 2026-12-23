import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useRouter } from 'expo-router';

import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { ThemedText } from '@/src/components/themed-text';
import { type AppTranslationKey, useI18n } from '@/src/i18n/index';
import { getPlanningHealth, type PlanningHealth } from '@/src/services/planning/planning-health-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';

export type PlanningHealthRoutes = {
  drafts: Href;
  hospitalityDrafts?: Href;
  emptySlots: Href;
  conflicts: Href;
};

type Indicator = {
  key: string;
  value: number;
  labelKey: AppTranslationKey;
  icon: keyof typeof Ionicons.glyphMap;
  tone: 'warning' | 'error';
  route: Href;
};

/** Evita repetir la consulta cuando foco y montaje llegan juntos. */
const MIN_RELOAD_INTERVAL_MS = 5_000;

type Props = {
  congregationId: string;
  routes: PlanningHealthRoutes;
  /** Cambia para volver a consultar (foco de pantalla o pull to refresh). */
  reloadToken: number;
};

export function PlanningHealthCard({ congregationId, routes, reloadToken }: Props) {
  const colors = useAppColors();
  const planningTarget = useTourTarget('home.planning');
  const styles = createStyles(colors);
  const router = useRouter();
  const { t } = useI18n();
  const [health, setHealth] = useState<PlanningHealth | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastRequestAt = useRef(0);
  const latestRequest = useRef(0);

  useEffect(() => {
    const now = Date.now();
    if (now - lastRequestAt.current < MIN_RELOAD_INTERVAL_MS) return;
    lastRequestAt.current = now;
    // Solo la respuesta más reciente pinta; una consulta omitida no descarta la que sigue en curso.
    const requestId = latestRequest.current + 1;
    latestRequest.current = requestId;
    setError(null);
    getPlanningHealth(congregationId).then(
      (result) => { if (latestRequest.current === requestId) setHealth(result); },
      (cause: unknown) => { if (latestRequest.current === requestId) setError(formatFirestoreError(cause)); },
    );
  }, [congregationId, reloadToken]);

  const indicators: Indicator[] = health ? [
    { key: 'drafts', value: health.pendingDrafts.meetings, labelKey: 'dashboard.planningHealth.pendingMeetings',
      icon: 'document-outline', tone: 'warning', route: routes.drafts },
    { key: 'hospitality', value: health.pendingDrafts.hospitality, labelKey: 'dashboard.planningHealth.hospitalityDrafts',
      icon: 'sparkles-outline', tone: 'warning', route: routes.hospitalityDrafts ?? routes.drafts },
    { key: 'slots', value: health.emptySlots, labelKey: 'dashboard.planningHealth.emptySlots',
      icon: 'person-add-outline', tone: 'warning', route: routes.emptySlots },
    { key: 'conflicts', value: health.conflicts, labelKey: 'dashboard.planningHealth.conflicts',
      icon: 'alert-circle-outline', tone: 'error', route: routes.conflicts },
  ] : [];
  const pending = indicators.filter((indicator) => indicator.value > 0);

  return (
    <View {...planningTarget} style={styles.card} accessibilityRole="summary">
      <View style={styles.heading}>
        <Ionicons name="pulse-outline" size={20} color={colors.primary} />
        <ThemedText style={styles.title}>{t('dashboard.planningHealth.title')}</ThemedText>
      </View>
      <ThemedText style={styles.subtitle}>
        {t('dashboard.planningHealth.window', { days: health?.windowDays ?? 28 })}
      </ThemedText>

      {error ? (
        <ThemedText style={styles.error}>{error}</ThemedText>
      ) : !health ? (
        <ActivityIndicator color={colors.primary} accessibilityLabel={t('dashboard.loading')} />
      ) : pending.length === 0 ? (
        <View style={styles.allClear}>
          <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
          <ThemedText style={styles.allClearText}>{t('dashboard.planningHealth.allClear')}</ThemedText>
        </View>
      ) : (
        <View style={styles.grid}>
          {pending.map((indicator) => {
            const toneColor = indicator.tone === 'error' ? colors.error : colors.warning;
            const label = t(indicator.labelKey);
            return (
              <TouchableOpacity
                key={indicator.key}
                style={styles.indicator}
                accessibilityRole="button"
                accessibilityLabel={`${indicator.value} ${label}`}
                onPress={() => router.push(indicator.route)}
                activeOpacity={0.85}
              >
                <Ionicons name={indicator.icon} size={18} color={toneColor} />
                <ThemedText style={[styles.value, { color: toneColor }]}>{indicator.value}</ThemedText>
                <ThemedText style={styles.label}>{label}</ThemedText>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 18,
      padding: 16,
      marginBottom: 16,
      gap: 10,
    },
    heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
    subtitle: { fontSize: 13, color: colors.textMuted },
    error: { fontSize: 13, color: colors.error },
    allClear: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    allClearText: { fontSize: 14, color: colors.textPrimary },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    indicator: {
      flexGrow: 1,
      flexBasis: 140,
      minHeight: 44,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 4,
    },
    value: { fontSize: 22, fontWeight: '800' },
    label: { fontSize: 13, color: colors.textSecondary },
  });
