import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import type { MeetingPartsProposal } from '@/src/modules/assignments/utils/meeting-parts-proposal';
import { type AppColors, useAppColors } from '@/src/styles';

interface MeetingPartsProposalPanelProps {
  result?: Pick<MeetingPartsProposal, 'filled' | 'vacancies'>;
  error?: string;
  proposing: boolean;
  disabled: boolean;
  onPropose: () => void;
}

export function MeetingPartsProposalPanel({
  result,
  error,
  proposing,
  disabled,
  onPropose,
}: MeetingPartsProposalPanelProps) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const isDisabled = disabled || proposing;

  const resultText = result && (result.filled > 0
    ? t('assignments.parts.filled', { count: result.filled })
    : t(result.vacancies.length > 0 ? 'assignments.parts.noneFilled' : 'assignments.parts.nothingToFill'));

  return (
    <View style={styles.panel}>
      <ThemedText style={styles.help}>{t('assignments.parts.help')}</ThemedText>
      <TouchableOpacity
        accessibilityRole="button"
        {...accessibilityStateProps({ disabled: isDisabled, busy: proposing })}
        style={[styles.button, isDisabled && styles.dim]}
        onPress={onPropose}
        disabled={isDisabled}
      >
        {proposing
          ? <ActivityIndicator size="small" color={colors.onPrimary} />
          : <Ionicons name="people-outline" size={18} color={colors.onPrimary} />}
        <ThemedText style={styles.buttonText}>
          {t(proposing ? 'assignments.parts.proposing' : 'assignments.parts.propose')}
        </ThemedText>
      </TouchableOpacity>

      {error ? <ThemedText accessibilityRole="alert" style={styles.error}>{error}</ThemedText> : null}
      {resultText ? (
        <ThemedText accessibilityLiveRegion="polite" style={styles.result}>{resultText}</ThemedText>
      ) : null}
      {result?.vacancies.map((vacancy) => (
        <ThemedText key={vacancy.assignmentKey} style={styles.help}>
          {t('assignments.parts.vacancy', {
            part: vacancy.title,
            reason: t(`assignments.parts.reasons.${vacancy.reason}`),
          })}
        </ThemedText>
      ))}
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    panel: {
      gap: 10,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.backgroundLight,
    },
    help: { fontSize: 12, color: colors.textMuted },
    button: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: colors.primary,
    },
    buttonText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
    result: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
    error: { fontSize: 13, color: colors.error },
    dim: { opacity: 0.5 },
  });
