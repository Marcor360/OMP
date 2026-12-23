import { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n';
import type { VacancyDiagnostic } from '@/src/modules/assignments/utils/vacancy-diagnostics';
import { summarizeVacancies } from '@/src/modules/assignments/utils/vacancy-summary';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type Props = {
  vacancies: VacancyDiagnostic[];
  formatDate: (dateKey: string) => string;
  /** Ausente si la persona no puede ver usuarios. */
  onOpenProfiles?: () => void;
};

/** Resumen corto de lo que falta cubrir: un motivo por línea y las fechas solo si se piden. */
export function VacancySummary({ vacancies, formatDate, onOpenProfiles }: Props) {
  const { t } = useI18n();
  const styles = createStyles(useAppColors());
  const [showDates, setShowDates] = useState(false);
  const groups = useMemo(() => summarizeVacancies(vacancies), [vacancies]);
  if (!groups.length) return null;

  const meetings = new Set(vacancies.map(({ meetingId }) => meetingId)).size;
  return (
    <View style={styles.box}>
      <ThemedText style={styles.title}>
        {t('hospitality.vacancySummary', { positions: vacancies.length, meetings })}
      </ThemedText>
      {groups.map(({ reason, roles }) => (
        <View key={reason} style={styles.group}>
          <ThemedText style={styles.reason}>{t(`hospitality.vacancyReasons.${reason}`)}</ThemedText>
          {showDates ? roles.map(({ roleKey, dates }) => (
            <ThemedText key={roleKey} style={styles.text}>
              {`${t(`hospitality.roles.${roleKey}`)}: ${dates.map(formatDate).join(' · ')}`}
            </ThemedText>
          )) : (
            <ThemedText style={styles.text}>
              {roles.map(({ roleKey }) => t(`hospitality.roles.${roleKey}`)).join(', ')}
            </ThemedText>
          )}
        </View>
      ))}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.button} onPress={() => setShowDates((current) => !current)} accessibilityRole="button" {...accessibilityStateProps({ expanded: showDates })}>
          <ThemedText style={styles.buttonText}>{t(showDates ? 'hospitality.vacancyHideDates' : 'hospitality.vacancyShowDates')}</ThemedText>
        </TouchableOpacity>
        {onOpenProfiles && groups.some(({ reason }) => reason === 'noAuthorized' || reason === 'participationLimit') ? (
          <TouchableOpacity style={styles.button} onPress={onOpenProfiles} accessibilityRole="button">
            <ThemedText style={styles.buttonText}>{t('hospitality.vacancyOpenProfiles')}</ThemedText>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  box: { marginTop: 8, borderWidth: 1, borderColor: `${colors.warning}66`, borderRadius: 12, backgroundColor: `${colors.warning}10`, padding: 12, gap: 8 },
  title: { color: colors.textPrimary, fontSize: 13, fontWeight: '800' },
  group: { gap: 2 },
  reason: { color: colors.textPrimary, fontSize: 12, fontWeight: '700' },
  text: { color: colors.textSecondary, fontSize: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.warning, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.warning, fontSize: 12, fontWeight: '800' },
});
