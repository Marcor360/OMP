import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { randomUUID } from 'expo-crypto';

import { ANNOUNCEMENT_LIMITS, findAnnouncementIssue, normalizeAnnouncement } from '@/functions/src/shared/announcements';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { sendAnnouncement } from '@/src/modules/announcements/services/announcements.service';
import { EventButton, EventSection, EventText } from '@/src/modules/events/components/EventPlanningFields';
import { useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

const createDraft = () => ({ title: '', body: '', requestId: randomUUID() });

export function AnnouncementForm({ onSent }: { onSent: () => Promise<void> }) {
  const colors = useAppColors();
  const { t } = useI18n();
  const [draft, setDraft] = useState(createDraft);
  const [sending, setSending] = useState(false);

  // Otro texto es otro anuncio; reintentar el mismo conserva su identificador.
  const change = (patch: { title?: string; body?: string }) =>
    setDraft((current) => ({ ...current, ...patch, requestId: randomUUID() }));

  const send = async () => {
    const content = normalizeAnnouncement(draft);
    if (findAnnouncementIssue(content)) {
      showAlert(t('announcements.formTitle'), t('announcements.missing'));
      return;
    }
    const confirmed = await confirmAlert({
      title: t('announcements.confirmTitle'),
      message: t('announcements.confirmMessage', { title: content.title }),
      confirmLabel: t('announcements.confirmSend'),
      cancelLabel: t('common.cancel'),
    });
    if (!confirmed) return;

    setSending(true);
    try {
      const { recipientCount: count } = await sendAnnouncement({ ...content, requestId: draft.requestId });
      setDraft(createDraft());
      showAlert(t('common.success'), count === 0 ? t('announcements.sentNone')
        : count === 1 ? t('announcements.sentOne') : t('announcements.sentMany', { count }));
      await onSent();
    } catch (error) {
      showAlert(t('common.error'), formatFirestoreError(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <EventSection>
      <ThemedText style={styles.title} heading={2}>{t('announcements.formTitle')}</ThemedText>
      <EventText
        label={t('announcements.titleLabel')}
        value={draft.title}
        maxLength={ANNOUNCEMENT_LIMITS.title}
        editable={!sending}
        onChangeText={(title) => change({ title })}
      />
      <EventText
        label={t('announcements.bodyLabel')}
        value={draft.body}
        maxLength={ANNOUNCEMENT_LIMITS.body}
        editable={!sending}
        multiline
        style={styles.body}
        onChangeText={(body) => change({ body })}
      />
      <ThemedText style={[styles.counter, { color: colors.textMuted }]}>
        {`${draft.body.length} / ${ANNOUNCEMENT_LIMITS.body}`}
      </ThemedText>
      <ThemedText style={[styles.hint, { color: colors.textMuted }]}>{t('announcements.hint')}</ThemedText>
      <EventButton
        label={t(sending ? 'announcements.sending' : 'announcements.send')}
        onPress={() => void send()}
        disabled={sending}
        primary
      />
    </EventSection>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '800' },
  body: { minHeight: 120, textAlignVertical: 'top' },
  counter: { fontSize: 12, textAlign: 'right' },
  hint: { fontSize: 12 },
});
