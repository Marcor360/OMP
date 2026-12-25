import React from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ParticipantSelectorField } from '@/src/components/meetings/midweek/ParticipantSelectorField';
import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { confirmAlert } from '@/src/utils/ui/alerts';
import { useI18n } from '@/src/i18n/index';
import { ThemedText } from '@/src/components/themed-text';
import { isElderOrServant } from '@/functions/src/shared/privileges';
import { isReservedPart } from '@/src/modules/assignments/utils/meeting-part-eligibility';
import { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { MidweekAssignment, createEmptyParticipant } from '@/src/types/midweek-meeting';

export interface AssignmentCardEditorErrors {
  title?: string;
  durationMinutes?: string;
  participants?: Record<string, string>;
}

interface AssignmentCardEditorProps {
  assignment: MidweekAssignment;
  users: ActiveCongregationUser[];
  disabled?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  onChange: (assignment: MidweekAssignment) => void;
  errors?: AssignmentCardEditorErrors;
  blockedUserIds?: Set<string>;
}

const normalizeParticipants = (
  assignment: MidweekAssignment,
  participants: MidweekAssignment['participants']
): MidweekAssignment['participants'] => {
  if (assignment.sectionId !== 'livingAsChristians') {
    return participants;
  }

  return participants.slice(0, 2);
};

export function AssignmentCardEditor({
  assignment,
  users,
  disabled,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRemove,
  onChange,
  errors,
  blockedUserIds,
}: AssignmentCardEditorProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();

  const isLivingAsChristians = assignment.sectionId === 'livingAsChristians';
  const isLocked = assignment.lockedFromMeetingEditor === true;
  const isDisabled = disabled || isLocked;
  const isReserved = isReservedPart({
    sectionKey: assignment.sectionId, title: assignment.title, roleLabel: assignment.theme,
  });
  const visibleParticipants = normalizeParticipants(assignment, assignment.participants);

  const ministry = assignment.sectionId === 'applyYourselfToTheFieldMinistry';
  const assistant = visibleParticipants[1];
  const paired = ministry && assistant?.isAssistant === true;

  const updateField = <K extends keyof MidweekAssignment>(
    key: K,
    value: MidweekAssignment[K]
  ) => {
    onChange({
      ...assignment,
      [key]: value,
      participants: normalizeParticipants(assignment, assignment.participants),
    });
  };

  const updateParticipants = (nextParticipants: MidweekAssignment['participants']) => {
    onChange({
      ...assignment,
      participants: normalizeParticipants(assignment, nextParticipants),
    });
  };

  const partName = assignment.title.trim() || t('meetings.part.title', { number: assignment.order + 1 });
  const durationValue =
    typeof assignment.durationMinutes === 'number' && Number.isFinite(assignment.durationMinutes)
      ? String(assignment.durationMinutes)
      : '';

  const addParticipant = () => {
    if (isLivingAsChristians && visibleParticipants.length >= 2) return;
    updateParticipants([...visibleParticipants, createEmptyParticipant()]);
  };

  const toggleAssistant = async () => {
    const next = [...visibleParticipants];
    if (!next.length) next.push(createEmptyParticipant());
    if (paired) {
      if ((assistant.userId || assistant.displayName.trim()) && !await confirmAlert({
        title: t('meetings.part.assistant'),
        message: t('meetings.part.removeAssistant', { name: assistant.displayName }),
        confirmLabel: t('meetings.participantSelector.remove'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      })) return;
      next.splice(1, 1);
    } else {
      next[1] = { ...(assistant ?? createEmptyParticipant()), isAssistant: true };
    }
    updateParticipants(next);
  };

  const participantLabel = (index: number): string => {
    if (paired && index < 2) return t(index === 0 ? 'meetings.part.lead' : 'meetings.part.assistant');
    if (!isLivingAsChristians) {
      return t('meetings.part.participantNumber', { number: index + 1 });
    }

    return t(index === 0 ? 'meetings.part.participantNumber' : 'meetings.part.participantOptional', { number: index + 1 });
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <ThemedText style={styles.cardTitle}>{t('meetings.part.title', { number: assignment.order + 1 })}</ThemedText>
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.iconAction, !canMoveUp && styles.disabled]}
            onPress={onMoveUp}
            disabled={isDisabled || !canMoveUp}
            accessibilityRole="button"
            accessibilityLabel={t('common.moveUpA11y', { name: partName })}
          >
            <Ionicons name="arrow-up-outline" size={16} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconAction, !canMoveDown && styles.disabled]}
            onPress={onMoveDown}
            disabled={isDisabled || !canMoveDown}
            accessibilityRole="button"
            accessibilityLabel={t('common.moveDownA11y', { name: partName })}
          >
            <Ionicons name="arrow-down-outline" size={16} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconAction}
            onPress={onRemove}
            disabled={isDisabled}
            accessibilityRole="button"
            accessibilityLabel={t('common.deleteItemA11y', { name: partName })}
          >
            <Ionicons name="trash-outline" size={16} color={colors.error} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.contentBlock}>
        <View style={styles.fieldWrap}>
          <ThemedText style={styles.label}>{t('meetings.part.name')}</ThemedText>
          <TextInput
            style={[styles.input, errors?.title && styles.inputError]}
            value={assignment.title}
            onChangeText={(next) => updateField('title', next)}
            placeholder={t('meetings.part.namePlaceholder')}
            accessibilityLabel={t('meetings.part.name')}
            placeholderTextColor={colors.textDisabled}
            editable={!isDisabled}
          />
          {errors?.title ? <ThemedText style={styles.errorText}>{errors.title}</ThemedText> : null}
        </View>

        <View style={styles.fieldWrap}>
          <ThemedText style={styles.label}>{t('meetings.part.theme')}</ThemedText>
          <TextInput
            style={styles.input}
            value={assignment.theme ?? ''}
            onChangeText={(next) => updateField('theme', next)}
            placeholder={t('meetings.part.themePlaceholder')}
            accessibilityLabel={t('meetings.part.theme')}
            placeholderTextColor={colors.textDisabled}
            editable={!isDisabled}
          />
        </View>

        <View style={styles.fieldWrap}>
          <ThemedText style={styles.label}>{t('meetings.part.duration')}</ThemedText>
          <TextInput
            style={[styles.input, errors?.durationMinutes && styles.inputError]}
            value={durationValue}
            onChangeText={(next) => {
              if (next.trim().length === 0) {
                updateField('durationMinutes', undefined);
                return;
              }

              const parsed = Number(next);
              if (!Number.isFinite(parsed)) {
                updateField('durationMinutes', undefined);
                return;
              }

              updateField('durationMinutes', parsed);
            }}
            placeholder="5"
            accessibilityLabel={t('meetings.part.duration')}
            placeholderTextColor={colors.textDisabled}
            keyboardType="number-pad"
            editable={!isDisabled}
          />
          {errors?.durationMinutes ? (
            <ThemedText style={styles.errorText}>{errors.durationMinutes}</ThemedText>
          ) : null}
        </View>
      </View>

      <View style={styles.participantsBlock}>
        <View style={styles.participantsHeader}>
          <ThemedText style={styles.participantTitle}>{t('meetings.part.participants')}</ThemedText>
          {ministry ? (
            <TouchableOpacity
              accessibilityRole="checkbox"
              accessibilityLabel={t('meetings.part.requiresAssistant')}
              {...accessibilityStateProps({ checked: paired, disabled: !!isDisabled })}
              disabled={isDisabled}
              onPress={toggleAssistant}
              style={styles.assistantToggle}
            >
              <Ionicons name={paired ? 'checkbox' : 'square-outline'} size={22} color={colors.primary} />
              <ThemedText>{t('meetings.part.requiresAssistant')}</ThemedText>
            </TouchableOpacity>
          ) : null}
          {!paired && (!isLivingAsChristians || visibleParticipants.length < 2) ? (
            <TouchableOpacity
              style={styles.addParticipantBtn}
              onPress={addParticipant}
              disabled={isDisabled}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={16} color={colors.onPrimary} />
              <ThemedText style={styles.addParticipantText}>
                {isLivingAsChristians && visibleParticipants.length === 1
                  ? t('meetings.part.addSecondParticipant')
                  : t('meetings.part.addParticipant')}
              </ThemedText>
            </TouchableOpacity>
          ) : null}
        </View>

        {isReserved ? (
          <ThemedText style={styles.emptyText}>{t('assignments.parts.reservedHint')}</ThemedText>
        ) : null}

        {isLocked && visibleParticipants.every((participant) => !participant.userId) ? (
          <ThemedText style={styles.lockedText}>{t('hospitality.awaitingAssignment')}</ThemedText>
        ) : (
          visibleParticipants.length === 0 ? (
            <ThemedText style={styles.emptyText}>{t('meetings.part.noParticipants')}</ThemedText>
          ) : (
            <View style={styles.participantsList}>
              {visibleParticipants.map((participant, participantIndex) => {
                const participantError = errors?.participants?.[participant.id];

                return (
                  <ParticipantSelectorField
                    key={participant.id}
                    participant={participant}
                    users={isReserved && participantIndex === 0 ? users.filter(isElderOrServant) : users}
                    disabled={isDisabled}
                    error={participantError}
                    allowManual={!participant.isAssistant || participant.mode === 'manual'}
                    title={participantLabel(participantIndex)}
                    canRemove={visibleParticipants.length > 1 && (!paired || participantIndex > 1)}
                    blockedUserIds={blockedUserIds}
                    onChange={(nextParticipant) => {
                      const nextParticipants = visibleParticipants.map((current, currentIndex) =>
                        currentIndex === participantIndex ? nextParticipant : current
                      );
                      updateParticipants(nextParticipants);
                    }}
                    onRemove={() => {
                      const nextParticipants = visibleParticipants.filter(
                        (_, currentIndex) => currentIndex !== participantIndex
                      );
                      updateParticipants(nextParticipants);
                    }}
                  />
                );
              })}
            </View>
          )
        )}
      </View>
      {isLocked ? (
        <ThemedText style={styles.lockedText}>
          {t('meetings.part.controlledElsewhere')}
        </ThemedText>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 12,
      gap: 12,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    cardTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    iconAction: {
      width: 32,
      height: 32,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.backgroundLight,
    },
    disabled: {
      opacity: 0.45,
    },
    contentBlock: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.backgroundLight,
      padding: 10,
      gap: 10,
    },
    participantsBlock: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.backgroundLight,
      padding: 10,
      gap: 10,
    },
    fieldWrap: {
      gap: 6,
    },
    label: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.surface,
      color: colors.textPrimary,
      fontSize: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    inputError: {
      borderColor: colors.error,
    },
    errorText: {
      color: colors.error,
      fontSize: 12,
    },
    lockedText: {
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: '600',
    },
    assistantToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
    participantsHeader: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    participantTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    addParticipantBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    addParticipantText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: '600',
    },
    participantsList: {
      gap: 10,
    },
    emptyText: {
      color: colors.textMuted,
      fontSize: 12,
    },
  });
