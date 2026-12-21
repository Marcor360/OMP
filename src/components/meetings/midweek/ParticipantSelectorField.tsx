import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { SearchField } from '@/src/components/forms/SearchField';
import { ThemedText } from '@/src/components/themed-text';
import { OUTGOING_TALK_BLOCK_MESSAGE } from '@/src/modules/assignments/utils/outgoing-talks';
import { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import { useAppColors, type AppColors as AppColorSet } from '@/src/styles';
import { ParticipantAssignment } from '@/src/types/midweek-meeting';
import { useI18n } from '@/src/i18n';
import { filterPersonCandidates } from '@/src/utils/search/person-search';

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
  title = 'Participante',
  canRemove = true,
  blockedUserIds,
}: ParticipantSelectorFieldProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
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
    if (blockedUserIds?.has(user.uid)) return;

    onChange({
      ...participant,
      mode: 'user',
      userId: user.uid,
      displayName: user.displayName,
      specialRoleKey: undefined,
      roleLabel: undefined,
    });
    setExpanded(false);
    setSearch('');
  };

  const selectedLabel = selectedUser?.displayName ?? participant.displayName;
  const visibleUsers = useMemo(() => filterPersonCandidates(users, search), [search, users]);

  return (
    <View style={styles.container}>
      <View style={styles.rowBetween}>
        <ThemedText style={styles.title}>{title}</ThemedText>
        {canRemove && onRemove ? (
          <TouchableOpacity onPress={onRemove} disabled={disabled} style={styles.removeButton}>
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
          <TouchableOpacity
            style={[styles.userSelectButton, error && styles.inputError]}
            onPress={() => setExpanded((current) => !current)}
            activeOpacity={0.8}
            disabled={disabled}
          >
            <ThemedText style={styles.userSelectText} numberOfLines={1}>
              {selectedLabel || t('meetings.participantSelector.placeholderUser')}
            </ThemedText>
            <Ionicons
              name={expanded ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>

          {expanded ? (
            <View style={styles.userListWrap}>
              {users.length > 0 ? (
                <SearchField
                  value={search}
                  onChangeText={setSearch}
                  placeholder={t('meetings.participantSelector.searchUser')}
                  style={styles.searchField}
                />
              ) : null}
              {users.length === 0 || visibleUsers.length === 0 ? (
                <ThemedText style={styles.emptyUsers}>
                  {t(users.length === 0 ? 'meetings.participantSelector.emptyActiveUsers' : 'meetings.participantSelector.noSearchResults')}
                </ThemedText>
              ) : (
                <ScrollView
                  style={styles.userList}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {visibleUsers.map((user) => {
                    const isSelected = participant.userId === user.uid;
                    const isBlocked = blockedUserIds?.has(user.uid) === true;

                    return (
                      <TouchableOpacity
                        key={user.uid}
                        style={[
                          styles.userOption,
                          isSelected && styles.userOptionSelected,
                          isBlocked && styles.userOptionDisabled,
                        ]}
                        onPress={() => selectUser(user)}
                        activeOpacity={0.7}
                        disabled={isBlocked}
                      >
                        <ThemedText
                          style={[
                            styles.userOptionText,
                            isSelected && styles.userOptionTextSelected,
                            isBlocked && styles.userOptionDisabledText,
                          ]}
                        >
                          {user.displayName}
                        </ThemedText>
                        {user.email ? <ThemedText style={styles.userOptionEmail}>{user.email}</ThemedText> : null}
                        {isBlocked ? (
                          <ThemedText style={styles.userOptionBlocked}>
                            {OUTGOING_TALK_BLOCK_MESSAGE}
                          </ThemedText>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          ) : null}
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
    userSelectButton: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    userSelectText: { flex: 1, fontSize: 14, color: colors.textPrimary },
    searchField: {
      margin: 8,
    },
    userListWrap: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    userList: {
      maxHeight: 220,
    },
    userOption: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 2,
    },
    userOptionSelected: {
      backgroundColor: colors.primary + '22',
    },
    userOptionDisabled: {
      opacity: 0.5,
    },
    userOptionText: { fontSize: 14, color: colors.textPrimary, fontWeight: '500' },
    userOptionTextSelected: { color: colors.primary, fontWeight: '700' },
    userOptionDisabledText: { color: colors.textDisabled },
    userOptionEmail: { fontSize: 11, color: colors.textMuted },
    userOptionBlocked: { fontSize: 11, color: colors.warning, fontWeight: '700' },
    emptyUsers: { paddingHorizontal: 12, paddingVertical: 12, color: colors.textMuted, fontSize: 13 },
    errorText: { color: colors.error, fontSize: 12 },
  });
