import React from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { isElderOrServant } from '@/functions/src/shared/privileges';
import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { TalkTopicPicker } from '@/src/components/meetings/weekend/TalkTopicPicker';
import { UserSelectField } from '@/src/components/forms/UserSelectField';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import {
  WeekendMeetingSessionDraft,
  WeekendSpeakerMode,
  createEmptyWeekendMeetingSession,
} from '@/src/services/meetings/weekend-meeting-adapter';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

interface WeekendSessionsEditorProps {
  sessions: WeekendMeetingSessionDraft[];
  users: ActiveCongregationUser[];
  disabled?: boolean;
  onChange: (sessions: WeekendMeetingSessionDraft[]) => void;
  blockedUserIds?: Set<string>;
  lockWatchtowerReader?: boolean;
}

export function WeekendSessionsEditor({
  sessions,
  users,
  disabled,
  onChange,
  blockedUserIds,
  lockWatchtowerReader,
}: WeekendSessionsEditorProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const appointedUsers = users.filter(isElderOrServant);

  const safeSessions =
    Array.isArray(sessions) && sessions.length > 0 ? sessions : [createEmptyWeekendMeetingSession(0)];

  const updateSession = (
    sessionId: string,
    updater: (session: WeekendMeetingSessionDraft) => WeekendMeetingSessionDraft
  ) => {
    onChange(
      safeSessions.map((session) => (session.id === sessionId ? updater(session) : session))
    );
  };

  const addSession = () => {
    onChange([...safeSessions, createEmptyWeekendMeetingSession(safeSessions.length)]);
  };

  const removeSession = (sessionId: string) => {
    if (safeSessions.length <= 1) return;
    onChange(safeSessions.filter((session) => session.id !== sessionId));
  };

  const setSpeakerMode = (
    session: WeekendMeetingSessionDraft,
    mode: WeekendSpeakerMode
  ): WeekendMeetingSessionDraft => {
    if (session.publicTalk.speaker.mode === mode) return session;

    return {
      ...session,
      publicTalk: {
        ...session.publicTalk,
        speaker: {
          ...session.publicTalk.speaker,
          mode,
          manualName: mode === 'manual' ? session.publicTalk.speaker.manualName : '',
          userId: mode === 'user' ? session.publicTalk.speaker.userId : '',
        },
      },
    };
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <ThemedText style={styles.title}>{t('meetings.weekend.title')}</ThemedText>
        <TouchableOpacity
          style={styles.addSessionButton}
          onPress={addSession}
          activeOpacity={0.8}
          disabled={disabled}
          accessibilityRole="button"
        >
          <Ionicons name="add-outline" size={15} color={colors.onPrimary} />
          <ThemedText style={styles.addSessionButtonText}>{t('meetings.weekend.addSession')}</ThemedText>
        </TouchableOpacity>
      </View>

      {safeSessions.map((session, index) => (
        <View key={session.id} style={styles.sessionCard}>
          <View style={styles.sessionHeader}>
            <ThemedText style={styles.sessionTitle}>{t('meetings.weekend.session', { number: index + 1 })}</ThemedText>
            {safeSessions.length > 1 ? (
              <TouchableOpacity
                style={styles.removeSessionButton}
                onPress={() => removeSession(session.id)}
                disabled={disabled}
                accessibilityRole="button"
              >
                <Ionicons name="trash-outline" size={14} color={colors.error} />
                <ThemedText style={styles.removeSessionText}>{t('meetings.weekend.removeSession')}</ThemedText>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.block}>
            <ThemedText style={styles.blockTitle}>{t('meetings.weekend.publicTalk')}</ThemedText>

            <View style={styles.fieldWrap}>
              <ThemedText style={styles.label}>{t('meetings.weekend.talkTitle')}</ThemedText>
              <TextInput
                accessibilityLabel={t('meetings.weekend.talkTitle')}
                style={styles.input}
                value={session.publicTalk.discourseTitle}
                onChangeText={(nextValue) =>
                  updateSession(session.id, (current) => ({
                    ...current,
                    publicTalk: { ...current.publicTalk, discourseTitle: nextValue },
                  }))
                }
                editable={!disabled}
                placeholder={t('meetings.weekend.talkTitlePlaceholder')}
                placeholderTextColor={colors.textDisabled}
              />
              <TalkTopicPicker
                disabled={disabled}
                onSelect={(discourseTitle) =>
                  updateSession(session.id, (current) => ({
                    ...current,
                    publicTalk: { ...current.publicTalk, discourseTitle },
                  }))
                }
              />
            </View>

            <View style={styles.fieldWrap}>
              <ThemedText style={styles.label}>{t('meetings.weekend.speaker')}</ThemedText>
              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[
                    styles.modeChip,
                    session.publicTalk.speaker.mode === 'manual' && styles.modeChipActive,
                  ]}
                  onPress={() => updateSession(session.id, (current) => setSpeakerMode(current, 'manual'))}
                  disabled={disabled}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  {...accessibilityStateProps({ selected: session.publicTalk.speaker.mode === 'manual' })}
                >
                  <ThemedText
                    style={[
                      styles.modeText,
                      session.publicTalk.speaker.mode === 'manual' && styles.modeTextActive,
                    ]}
                  >
                    {t('meetings.weekend.manual')}
                  </ThemedText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modeChip,
                    session.publicTalk.speaker.mode === 'user' && styles.modeChipActive,
                  ]}
                  onPress={() => updateSession(session.id, (current) => setSpeakerMode(current, 'user'))}
                  disabled={disabled}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  {...accessibilityStateProps({ selected: session.publicTalk.speaker.mode === 'user' })}
                >
                  <ThemedText
                    style={[
                      styles.modeText,
                      session.publicTalk.speaker.mode === 'user' && styles.modeTextActive,
                    ]}
                  >
                    {t('meetings.weekend.systemUser')}
                  </ThemedText>
                </TouchableOpacity>
              </View>
            </View>

            {session.publicTalk.speaker.mode === 'manual' ? (
              <View style={styles.fieldWrap}>
                <ThemedText style={styles.label}>{t('meetings.weekend.manualName')}</ThemedText>
                <TextInput
                  accessibilityLabel={t('meetings.weekend.manualName')}
                  style={styles.input}
                  value={session.publicTalk.speaker.manualName}
                  onChangeText={(nextValue) =>
                    updateSession(session.id, (current) => ({
                      ...current,
                      publicTalk: {
                        ...current.publicTalk,
                        speaker: {
                          ...current.publicTalk.speaker,
                          manualName: nextValue,
                          userId: '',
                          assigneeNameSnapshot: nextValue,
                        },
                      },
                    }))
                  }
                  editable={!disabled}
                  placeholder={t('meetings.weekend.manualNamePlaceholder')}
                  placeholderTextColor={colors.textDisabled}
                />
              </View>
            ) : (
              <View style={styles.fieldWrap}>
                <ThemedText style={styles.label}>{t('meetings.weekend.systemUserRequired')}</ThemedText>
                <ThemedText style={styles.label}>{t('assignments.parts.reservedHint')}</ThemedText>
                <UserSelectField
                  title={t('meetings.weekend.systemUserRequired')}
                  selectedUserId={session.publicTalk.speaker.userId}
                  selectedName={session.publicTalk.speaker.assigneeNameSnapshot}
                  users={appointedUsers}
                  disabled={disabled}
                  placeholder={t('meetings.weekend.selectSpeaker')}
                  blockedUserIds={blockedUserIds}
                  onSelect={(user) =>
                    updateSession(session.id, (current) => ({
                      ...current,
                      publicTalk: {
                        ...current.publicTalk,
                        speaker: {
                          ...current.publicTalk.speaker,
                          userId: user.uid,
                          manualName: '',
                          assigneeNameSnapshot: user.displayName,
                        },
                      },
                    }))
                  }
                />
              </View>
            )}
          </View>

          <View style={styles.block}>
            <ThemedText style={styles.blockTitle}>{t('meetings.weekend.watchtowerStudy')}</ThemedText>

            <View style={styles.fieldWrap}>
              <ThemedText style={styles.label}>{t('meetings.weekend.studyTheme')}</ThemedText>
              <TextInput
                accessibilityLabel={t('meetings.weekend.studyTheme')}
                style={styles.input}
                value={session.watchtowerStudy.theme}
                onChangeText={(nextValue) =>
                  updateSession(session.id, (current) => ({
                    ...current,
                    watchtowerStudy: { ...current.watchtowerStudy, theme: nextValue },
                  }))
                }
                editable={!disabled}
                placeholder={t('meetings.weekend.studyThemePlaceholder')}
                placeholderTextColor={colors.textDisabled}
              />
            </View>

            <View style={styles.fieldWrap}>
              <ThemedText style={styles.label}>{t('meetings.weekend.conductor')}</ThemedText>
              <ThemedText style={styles.label}>{t('assignments.parts.reservedHint')}</ThemedText>
              <UserSelectField
                title={t('meetings.weekend.conductor')}
                selectedUserId={session.watchtowerStudy.conductor.userId}
                selectedName={session.watchtowerStudy.conductor.assigneeNameSnapshot}
                users={appointedUsers}
                disabled={disabled}
                placeholder={t('meetings.weekend.selectConductor')}
                blockedUserIds={blockedUserIds}
                onSelect={(user) =>
                  updateSession(session.id, (current) => ({
                    ...current,
                    watchtowerStudy: {
                      ...current.watchtowerStudy,
                      conductor: {
                        ...current.watchtowerStudy.conductor,
                        userId: user.uid,
                        assigneeNameSnapshot: user.displayName,
                      },
                    },
                  }))
                }
              />
            </View>

            <View style={styles.fieldWrap}>
              <ThemedText style={styles.label}>{t('meetings.weekend.reader')}</ThemedText>
              <UserSelectField
                title={t('meetings.weekend.reader')}
                selectedUserId={session.watchtowerStudy.reader.userId}
                selectedName={session.watchtowerStudy.reader.assigneeNameSnapshot}
                users={users}
                disabled={disabled || lockWatchtowerReader}
                placeholder={
                  t(lockWatchtowerReader ? 'hospitality.awaitingAssignment' : 'meetings.weekend.selectReader')
                }
                blockedUserIds={blockedUserIds}
                onSelect={(user) =>
                  updateSession(session.id, (current) => ({
                    ...current,
                    watchtowerStudy: {
                      ...current.watchtowerStudy,
                      reader: {
                        ...current.watchtowerStudy.reader,
                        userId: user.uid,
                        assigneeNameSnapshot: user.displayName,
                      },
                    },
                  }))
                }
              />
            </View>
            {lockWatchtowerReader ? (
              <ThemedText style={styles.lockedText}>
                {t('meetings.part.controlledElsewhere')}
              </ThemedText>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    container: { gap: 12 },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    title: { fontSize: 16, fontWeight: '800', color: colors.textSecondary },
    addSessionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    addSessionButtonText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    sessionCard: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
      padding: 12,
      gap: 12,
    },
    sessionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    sessionTitle: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
    removeSessionButton: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4 },
    removeSessionText: { color: colors.error, fontSize: 12, fontWeight: '700' },
    block: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.backgroundLight,
      padding: 10,
      gap: 10,
    },
    blockTitle: { fontSize: 13, fontWeight: '800', color: colors.textSecondary },
    fieldWrap: { gap: 6 },
    label: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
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
    modeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    modeChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      backgroundColor: colors.surface,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    modeChipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
    modeText: { fontSize: 12, color: colors.textMuted, fontWeight: '700' },
    modeTextActive: { color: colors.onPrimary },
    lockedText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  });
