import React, { useMemo } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { UserSelectField } from '@/src/components/forms/UserSelectField';
import { ThemedText } from '@/src/components/themed-text';
import { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import { useAppColors, type AppColors as AppColorSet } from '@/src/styles';
import { ParticipantAssignment } from '@/src/types/midweek-meeting';
import { useI18n } from '@/src/i18n';

interface ParticipantSelectorFieldProps {
  participant: ParticipantAssignment;
  users: ActiveCongregationUser[];
  disabled?: boolean;
  onChange: (participant: ParticipantAssignment) => void;
  onRemove?: () => void;
  error?: string;
  allowManual?: boolean;
  title?: string;
  canRemove?: boolean;
  blockedUserIds?: Set<string>;
}

export function ParticipantSelectorField({
  participant,
  users,
  disabled,
  onChange,
  onRemove,
  error,
  allowManual = true,
  title,
  canRemove = true,
  blockedUserIds,
}: ParticipantSelectorFieldProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();

  const selectedUser = useMemo(
    () => users.find((user) => user.uid === participant.userId),
    [participant.userId, users]
  );

  const currentMode = participant.mode === 'user' ? 'user' : 'manual';

  const updateMode = (mode: 'user' | 'manual') => {
    if (mode === currentMode) return;
    onChange({
      ...participant,
      mode,
      userId: mode === 'user' ? participant.userId : undefined,
      displayName: mode === 'manual' ? participant.displayName : selectedUser?.displayName ?? '',
      specialRoleKey: undefined,
      roleLabel: undefined,
    });
  };

  const selectUser = (user: ActiveCongregationUser) => {
    onChange({
      ...participant,
      mode: 'user',
      userId: user.uid,
      displayName: user.displayName,
      specialRoleKey: undefined,
      roleLabel: undefined,
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.rowBetween}>
        <ThemedText style={styles.title}>{title ?? t('meetings.part.participant')}</ThemedText>
        {canRemove && onRemove ? (
          <TouchableOpacity onPress={onRemove} disabled={disabled} style={styles.removeButton} accessibilityRole="button">
            <Ionicons name="trash-outline" size={16} color={colors.error} />
            <ThemedText style={styles.removeText}>{t('meetings.participantSelector.remove')}</ThemedText>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[styles.modeChip, currentMode === 'user' && styles.modeChipActive]}
          onPress={() => updateMode('user')}
          activeOpacity={0.8}
          disabled={disabled}
          accessibilityRole="button"
          {...accessibilityStateProps({ selected: currentMode === 'user' })}
        >
          <ThemedText style={[styles.modeText, currentMode === 'user' && styles.modeTextActive]}>
            {t('meetings.participantSelector.modeUser')}
          </ThemedText>
        </TouchableOpacity>

        {allowManual ? (
          <TouchableOpacity
            style={[styles.modeChip, currentMode === 'manual' && styles.modeChipActive]}
            onPress={() => updateMode('manual')}
            activeOpacity={0.8}
            disabled={disabled}
            accessibilityRole="button"
            {...accessibilityStateProps({ selected: currentMode === 'manual' })}
          >
            <ThemedText style={[styles.modeText, currentMode === 'manual' && styles.modeTextActive]}>
              {t('meetings.participantSelector.modeManual')}
            </ThemedText>
          </TouchableOpacity>
        ) : null}
      </View>

      {currentMode === 'manual' ? (
        <View style={styles.fieldWrap}>
          <ThemedText style={styles.label}>{t('meetings.participantSelector.labelManual')}</ThemedText>
          <TextInput
            accessibilityLabel={t('meetings.participantSelector.labelManual')}
            style={[styles.input, error && styles.inputError]}
            value={participant.displayName}
            onChangeText={(nextName) =>
              onChange({
                ...participant,
                mode: 'manual',
                userId: undefined,
                displayName: nextName,
                specialRoleKey: undefined,
                roleLabel: undefined,
              })
            }
            placeholder={t('meetings.participantSelector.placeholderManual')}
            placeholderTextColor={colors.textDisabled}
            editable={!disabled}
          />
        </View>
      ) : (
        <View style={styles.fieldWrap}>
          <ThemedText style={styles.label}>{t('meetings.participantSelector.labelSystemUser')}</ThemedText>
          <UserSelectField
            title={title ?? t('meetings.part.participant')}
            users={users}
            selectedUserId={participant.userId}
            selectedName={participant.displayName}
            placeholder={t('meetings.participantSelector.placeholderUser')}
            blockedUserIds={blockedUserIds}
            disabled={disabled}
            hasError={Boolean(error)}
            onSelect={selectUser}
          />
        </View>
      )}

      {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    container: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.backgroundLight,
      borderRadius: 10,
      padding: 10,
      gap: 10,
    },
    rowBetween: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    title: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
    removeButton: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4 },
    removeText: { fontSize: 12, color: colors.error, fontWeight: '600' },
    modeRow: { flexDirection: 'row', gap: 8 },
    modeChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: colors.surface,
    },
    modeChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    modeText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    modeTextActive: { color: colors.onPrimary },
    fieldWrap: { gap: 6 },
    label: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: 10,
      color: colors.textPrimary,
      fontSize: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    inputError: {
      borderColor: colors.error,
    },
    errorText: { color: colors.error, fontSize: 12 },
  });
