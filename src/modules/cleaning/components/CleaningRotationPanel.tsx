import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

interface CleaningRotationPanelProps {
  turns: { id: string; name: string; turns: number }[];
  hasVacancies: boolean;
  canUndo: boolean;
  rotating: boolean;
  disabled: boolean;
  onRotate: () => void;
  onUndo: () => void;
}

export function CleaningRotationPanel({
  turns,
  hasVacancies,
  canUndo,
  rotating,
  disabled,
  onRotate,
  onUndo,
}: CleaningRotationPanelProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const blocked = disabled || rotating;
  const actionLabel = hasVacancies ? t('cleaning.rotation.assign') : t('cleaning.rotation.redo');

  return (
    <View style={styles.panel}>
      <ThemedText style={styles.title}>{t('cleaning.rotation.title')}</ThemedText>
      <ThemedText style={styles.description}>
        {canUndo ? t('cleaning.rotation.reviewHint') : t('cleaning.rotation.description')}
      </ThemedText>
      <View style={styles.row}>
        {turns.map((group) => (
          <View key={group.id} style={styles.turnPill}>
            <ThemedText style={styles.turnText}>
              {t('cleaning.rotation.groupTurns', { group: group.name, count: group.turns })}
            </ThemedText>
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.button, blocked && styles.buttonDisabled]}
          onPress={onRotate}
          disabled={blocked}
          accessibilityRole="button"
          {...accessibilityStateProps({ disabled: blocked, busy: rotating })}
        >
          <Ionicons name="sync-outline" size={16} color={colors.primary} />
          <ThemedText style={styles.buttonText}>
            {rotating ? t('cleaning.rotation.assigning') : actionLabel}
          </ThemedText>
        </TouchableOpacity>
        {canUndo ? (
          <TouchableOpacity
            style={[styles.button, blocked && styles.buttonDisabled]}
            onPress={onUndo}
            disabled={blocked}
            accessibilityRole="button"
          >
            <Ionicons name="arrow-undo-outline" size={16} color={colors.primary} />
            <ThemedText style={styles.buttonText}>{t('cleaning.rotation.undo')}</ThemedText>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    panel: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: 8,
      padding: 12,
      gap: 10,
    },
    title: {
      color: colors.textPrimary,
      fontSize: 15,
      fontWeight: '800',
    },
    description: {
      color: colors.textMuted,
      fontSize: 12,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    turnPill: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceRaised,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    turnText: {
      color: colors.textPrimary,
      fontSize: 12,
      fontWeight: '700',
    },
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: colors.primary + '66',
      backgroundColor: colors.primary + '14',
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 9,
    },
    buttonDisabled: {
      opacity: 0.55,
    },
    buttonText: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: '800',
    },
  });
