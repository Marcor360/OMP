import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n';
import { type PlanningMonth, planningMonthLabel } from '@/src/modules/assignments/utils/planning-months';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type Props = {
  months: PlanningMonth[];
  /** Días que se usarán para crear, por ejemplo "Mié" y "Dom". */
  midweekDay: string;
  weekendDay: string;
  busy: boolean;
  onCreate: (months: PlanningMonth[]) => void;
  onReview: () => void;
  onDismiss: () => void;
};

const capitalize = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

/** Pregunta qué meses crear. Nunca crea nada sin que la persona elija el mes. */
export function PlanningMonthsPanel({ months, midweekDay, weekendDay, busy, onCreate, onReview, onDismiss }: Props) {
  const { locale, t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const label = (month: PlanningMonth) => planningMonthLabel(month.id, locale);
  // La ventana de planeación admite dos meses como máximo. Hermes no incluye Intl.ListFormat.
  const labels = ([first, second]: PlanningMonth[]) => second
    ? t('hospitality.monthsPair', { first: label(first), second: label(second) })
    : label(first);
  const creatable = months.filter((month) => month.missing > 0);
  const withMeetings = months.filter((month) => month.existing > 0);

  const title = !creatable.length
    ? t('hospitality.monthsAllExist')
    : withMeetings.length
      ? t('hospitality.monthsSomeMissing')
      : t('hospitality.monthsNone', { months: labels(creatable) });

  const status = (month: PlanningMonth): string => {
    if (month.missing > 0 && month.existing > 0) {
      return t('hospitality.monthPartial', { existing: month.existing, missing: month.missing });
    }
    if (month.missing > 0) return t('hospitality.monthEmpty', { missing: month.missing });
    return month.existing > 0 ? t('hospitality.monthExists', { existing: month.existing }) : t('hospitality.monthNoDates');
  };

  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      <ThemedText style={styles.title}>{title}</ThemedText>
      {creatable.length ? (
        <ThemedText style={styles.text}>
          {t('hospitality.monthsQuestion', { midweek: midweekDay, weekend: weekendDay })}
        </ThemedText>
      ) : null}

      {months.map((month) => (
        <View key={month.id} style={styles.month}>
          <View style={styles.monthCopy}>
            <ThemedText style={styles.monthName}>{capitalize(label(month))}</ThemedText>
            <ThemedText style={styles.text}>{status(month)}</ThemedText>
          </View>
          {month.missing > 0 ? (
            <TouchableOpacity
              style={[styles.button, styles.primary, busy && styles.dim]}
              disabled={busy}
              onPress={() => onCreate([month])}
              accessibilityRole="button"
            >
              <ThemedText style={styles.primaryText}>{t('hospitality.monthsCreate', { months: label(month) })}</ThemedText>
            </TouchableOpacity>
          ) : (
            <Ionicons name="checkmark-circle-outline" size={20} color={colors.success} />
          )}
        </View>
      ))}

      <View style={styles.actions}>
        {creatable.length > 1 ? (
          <TouchableOpacity style={[styles.button, busy && styles.dim]} disabled={busy} onPress={() => onCreate(creatable)} accessibilityRole="button">
            <ThemedText style={styles.buttonText}>{t('hospitality.monthsCreate', { months: labels(creatable) })}</ThemedText>
          </TouchableOpacity>
        ) : null}
        {withMeetings.length ? (
          <TouchableOpacity style={styles.button} onPress={onReview} accessibilityRole="button">
            <ThemedText style={styles.buttonText}>{t('hospitality.monthsReview')}</ThemedText>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[styles.button, styles.quiet]} onPress={onDismiss} accessibilityRole="button">
          <ThemedText style={styles.text}>{t(creatable.length ? 'hospitality.monthsNotNow' : 'common.close')}</ThemedText>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  panel: { borderWidth: 1, borderColor: `${colors.primary}66`, borderRadius: 14, backgroundColor: `${colors.primary}0D`, padding: 14, gap: 12 },
  title: { color: colors.textPrimary, fontSize: 15, fontWeight: '800' },
  text: { color: colors.textSecondary, fontSize: 12 },
  month: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  monthCopy: { flex: 1, minWidth: 180, gap: 2 },
  monthName: { color: colors.textPrimary, fontSize: 14, fontWeight: '800' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.primary, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.primary, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  primary: { backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  quiet: { borderColor: 'transparent' },
  dim: { opacity: 0.55 },
});
