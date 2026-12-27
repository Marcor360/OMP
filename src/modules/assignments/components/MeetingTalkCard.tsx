import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';

import { PublicTalkEditor } from '@/src/components/meetings/weekend/PublicTalkEditor';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { getScheduledOutgoingTalksForWeek } from '@/src/modules/assignments/services/outgoing-talks.service';
import { getMeetingTalks, type PublicTalk } from '@/src/modules/assignments/utils/meeting-talks';
import { getBlockedOutgoingTalkUserIds } from '@/src/modules/assignments/utils/outgoing-talks';
import { getWeekendSpeakerDisplayName } from '@/src/services/meetings/weekend-meeting-adapter';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import type { Meeting } from '@/src/types/meeting';

interface MeetingTalkCardProps {
  meeting: Meeting;
  users: ActiveCongregationUser[];
  congregationId: string;
  /** Devuelve `true` si se guardó; si no, la tarjeta conserva lo escrito. */
  onSave: (talks: PublicTalk[]) => Promise<boolean>;
}

export function MeetingTalkCard({ meeting, users, congregationId, onSave }: MeetingTalkCardProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t, formatDate } = useI18n();
  const [draft, setDraft] = useState<PublicTalk[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [blockedUserIds, setBlockedUserIds] = useState<Set<string>>();

  const talks = getMeetingTalks(meeting);
  const dateMillis = (meeting.meetingDate ?? meeting.startDate).toMillis();
  const dateLabel = formatDate(new Date(dateMillis), { weekday: 'long', day: 'numeric', month: 'long' });
  const isEditing = draft !== null;

  useEffect(() => {
    if (!isEditing) return;
    let cancelled = false;
    const date = new Date(dateMillis);
    // Solo es una ayuda visual: el servidor vuelve a revisar las salidas al guardar.
    getScheduledOutgoingTalksForWeek(congregationId, date)
      .then((items) => { if (!cancelled) setBlockedUserIds(getBlockedOutgoingTalkUserIds(date, items)); })
      .catch(() => { if (!cancelled) setBlockedUserIds(undefined); });
    return () => { cancelled = true; };
  }, [congregationId, dateMillis, isEditing]);

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const saved = await onSave(draft);
    setSaving(false);
    if (saved) setDraft(null);
  };

  return (
    <View style={[styles.card, isEditing && styles.editing]}>
      <View style={styles.header}>
        <ThemedText style={styles.date} heading={2}>{dateLabel}</ThemedText>
        <ThemedText style={styles.status}>{t(`meeting.publication.${meeting.publicationStatus ?? 'draft'}`)}</ThemedText>
      </View>

      {talks.map((talk, index) => (
        <View key={index} style={styles.talk}>
          {talks.length > 1
            ? <ThemedText style={styles.hint}>{t('meetings.weekend.session', { number: index + 1 })}</ThemedText>
            : null}
          <ThemedText style={styles.topic}>{talk.discourseTitle || t('meetingTalks.noTopic')}</ThemedText>
          <ThemedText style={styles.hint}>
            {t('meetingTalks.speaker', { name: getWeekendSpeakerDisplayName(talk.speaker, t('meetingTalks.noSpeaker')) })}
          </ThemedText>
          {draft?.[index] ? (
            <PublicTalkEditor
              publicTalk={draft[index]}
              users={users}
              disabled={saving}
              blockedUserIds={blockedUserIds}
              onChange={(next) => setDraft((current) =>
                current?.map((item, position) => (position === index ? next : item)) ?? null)}
            />
          ) : null}
        </View>
      ))}

      <View style={styles.actions}>
        {isEditing ? (
          <>
            <TouchableOpacity style={styles.button} disabled={saving} onPress={() => setDraft(null)} accessibilityRole="button">
              <ThemedText style={styles.secondaryText}>{t('common.cancel')}</ThemedText>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.saveButton, saving && styles.disabled]}
              disabled={saving}
              onPress={() => void save()}
              accessibilityRole="button"
            >
              {saving
                ? <ActivityIndicator color={colors.onPrimary} />
                : <ThemedText style={styles.saveText}>{t('meetingTalks.save')}</ThemedText>}
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={[styles.button, styles.editButton]}
            onPress={() => setDraft(talks)}
            accessibilityRole="button"
            accessibilityLabel={t('meetingTalks.editFor', { date: dateLabel })}
          >
            <ThemedText style={styles.secondaryText}>{t('meetingTalks.edit')}</ThemedText>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      gap: 10,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
      padding: 12,
    },
    editing: { borderColor: colors.primary },
    header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
    date: { color: colors.textPrimary, fontSize: 15, fontWeight: '800' },
    status: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    talk: { gap: 6 },
    topic: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
    hint: { color: colors.textMuted, fontSize: 13 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
    button: { minHeight: 44, borderRadius: 9, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    editButton: { borderWidth: 1, borderColor: colors.border },
    saveButton: { backgroundColor: colors.primary },
    secondaryText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
    saveText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
    disabled: { opacity: 0.6 },
  });
