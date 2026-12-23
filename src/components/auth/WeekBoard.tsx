import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { type AppTranslationKey, useI18n } from '@/src/i18n/index';
import { BrandPalette } from '@/src/styles';

const DAYS_IN_WEEK = 7;

/** Semana de ejemplo: ilustra qué organiza OMP, no muestra datos de la congregación. */
const LANES: { labelKey: AppTranslationKey; color: string; days: readonly number[] }[] = [
  { labelKey: 'tabs.meetings', color: BrandPalette.white, days: [1, 5] },
  { labelKey: 'tabs.preaching', color: BrandPalette.logoTeal, days: [0, 2, 3, 5, 6] },
  { labelKey: 'tabs.cleaning', color: BrandPalette.logoOrchid, days: [1, 5] },
  { labelKey: 'territories.title', color: BrandPalette.logoSky, days: [2, 3, 4] },
];

const getCurrentWeek = (today: Date): Date[] => {
  const mondayOffset = (today.getDay() + 6) % DAYS_IN_WEEK;
  return Array.from({ length: DAYS_IN_WEEK }, (_, index) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset + index)
  );
};

/** La semana en curso con hoy marcado. `showLanes` agrega las áreas que organiza la app. */
export function WeekBoard({ showLanes = false }: { showLanes?: boolean }) {
  const { t, formatDate } = useI18n();
  const today = new Date();

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={styles.board}
    >
      <View style={styles.row}>
        {getCurrentWeek(today).map((day) => {
          const isToday = day.getDate() === today.getDate();
          return (
            <View key={day.getTime()} style={[styles.day, isToday && styles.today]}>
              <ThemedText style={[styles.weekday, isToday && styles.todayText]}>
                {formatDate(day, { weekday: 'narrow' })}
              </ThemedText>
              <ThemedText style={[styles.date, isToday && styles.todayText]}>{day.getDate()}</ThemedText>
            </View>
          );
        })}
      </View>

      {showLanes ? LANES.map(({ labelKey, color, days }) => (
        <View key={labelKey} style={styles.lane}>
          <ThemedText style={styles.laneLabel}>{t(labelKey)}</ThemedText>
          <View style={styles.row}>
            {Array.from({ length: DAYS_IN_WEEK }, (_, day) => (
              <View key={day} style={[styles.slot, days.includes(day) && { backgroundColor: color }]} />
            ))}
          </View>
        </View>
      )) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    width: '100%',
    gap: 18,
  },
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 12,
  },
  today: {
    backgroundColor: BrandPalette.white,
  },
  weekday: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 12,
    lineHeight: 16,
  },
  date: {
    color: BrandPalette.white,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
  },
  todayText: {
    color: BrandPalette.deepBlue,
  },
  lane: {
    gap: 6,
  },
  laneLabel: {
    color: BrandPalette.white,
    fontSize: 14,
    lineHeight: 18,
  },
  slot: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
});
