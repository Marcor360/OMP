import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

import { isElderOrServant } from '@/functions/src/shared/privileges';
import { UserSelectField } from '@/src/components/forms/UserSelectField';
import { TalkTopicPicker } from '@/src/components/meetings/weekend/TalkTopicPicker';
import { createWeekendBlockStyles } from '@/src/components/meetings/weekend/weekend-block-styles';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import type { WeekendMeetingSessionDraft, WeekendSpeakerMode } from '@/src/services/meetings/weekend-meeting-adapter';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

export type PublicTalkDraft = WeekendMeetingSessionDraft['publicTalk'];

const SPEAKER_MODES = [
  { mode: 'manual', labelKey: 'meetings.weekend.manual' },
  { mode: 'user', labelKey: 'meetings.weekend.systemUser' },
] as const;

interface PublicTalkEditorProps {
  publicTalk: PublicTalkDraft;
  users: ActiveCongregationUser[];
  disabled?: boolean;
  blockedUserIds?: Set<string>;
  onChange: (publicTalk: PublicTalkDraft) => void;
}

/** Tema y discursante del discurso público de una reunión de fin de semana. */
export function PublicTalkEditor({ publicTalk, users, disabled, blockedUserIds, onChange }: PublicTalkEditorProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { speaker } = publicTalk;

  const setTitle = (discourseTitle: string) => onChange({ ...publicTalk, discourseTitle });
  const setSpeaker = (changes: Partial<PublicTalkDraft['speaker']>) =>
    onChange({ ...publicTalk, speaker: { ...speaker, ...changes } });
  const setMode = (mode: WeekendSpeakerMode) => {
    if (speaker.mode === mode) return;
    setSpeaker({
      mode,
      manualName: mode === 'manual' ? speaker.manualName : '',
      userId: mode === 'user' ? speaker.userId : '',
    });
  };

  return (
    <View style={styles.block}>
      <ThemedText style={styles.blockTitle}>{t('meetings.weekend.publicTalk')}</ThemedText>

      <View style={styles.fieldWrap}>
        <ThemedText style={styles.label}>{t('meetings.weekend.talkTitle')}</ThemedText>
        <TextInput
          accessibilityLabel={t('meetings.weekend.talkTitle')}
          style={styles.input}
          value={publicTalk.discourseTitle}
          onChangeText={setTitle}
          editable={!disabled}
          placeholder={t('meetings.weekend.talkTitlePlaceholder')}
          placeholderTextColor={colors.textDisabled}
        />
        <TalkTopicPicker disabled={disabled} onSelect={setTitle} />
      </View>

      <View style={styles.fieldWrap}>
        <ThemedText style={styles.label}>{t('meetings.weekend.speaker')}</ThemedText>
        <View style={styles.modeRow}>
          {SPEAKER_MODES.map(({ mode, labelKey }) => (
            <TouchableOpacity
              key={mode}
              style={[styles.modeChip, speaker.mode === mode && styles.modeChipActive]}
              onPress={() => setMode(mode)}
              disabled={disabled}
              activeOpacity={0.8}
              accessibilityRole="button"
              {...accessibilityStateProps({ selected: speaker.mode === mode })}
            >
              <ThemedText style={[styles.modeText, speaker.mode === mode && styles.modeTextActive]}>
                {t(labelKey)}
              </ThemedText>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {speaker.mode === 'manual' ? (
        <View style={styles.fieldWrap}>
          <ThemedText style={styles.label}>{t('meetings.weekend.manualName')}</ThemedText>
          <TextInput
            accessibilityLabel={t('meetings.weekend.manualName')}
            style={styles.input}
            value={speaker.manualName}
            onChangeText={(name) => setSpeaker({ manualName: name, userId: '', assigneeNameSnapshot: name })}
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
            selectedUserId={speaker.userId}
            selectedName={speaker.assigneeNameSnapshot}
            users={users.filter(isElderOrServant)}
            disabled={disabled}
            placeholder={t('meetings.weekend.selectSpeaker')}
            blockedUserIds={blockedUserIds}
            onSelect={(user) =>
              setSpeaker({ userId: user.uid, manualName: '', assigneeNameSnapshot: user.displayName })
            }
          />
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: AppColorSet) => ({
  ...createWeekendBlockStyles(colors),
  ...StyleSheet.create({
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
  }),
});
