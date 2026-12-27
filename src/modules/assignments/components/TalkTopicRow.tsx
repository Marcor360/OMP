import { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import {
  formatTalkTopic,
  MAX_TALK_TOPIC_TITLE,
  type TalkTopic,
  type TalkTopicInput,
} from '@/functions/src/shared/talk-topics';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type TalkTopicRowProps = {
  topic: TalkTopic;
  disabled: boolean;
  /** Devuelve si se guardó; si no, la fila conserva lo escrito. */
  onSave: (input: TalkTopicInput) => Promise<boolean>;
  onDelete: () => void;
};

export function TalkTopicRow({ topic, disabled, onSave, onDelete }: TalkTopicRowProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const [draft, setDraft] = useState<{ number: string; title: string } | null>(null);

  if (!draft) {
    return (
      <View style={styles.card}>
        <ThemedText style={styles.title}>{formatTalkTopic(topic)}</ThemedText>
        <TouchableOpacity
          style={styles.iconButton}
          disabled={disabled}
          onPress={() => setDraft({ number: topic.number === null ? '' : String(topic.number), title: topic.title })}
          accessibilityRole="button"
          accessibilityLabel={t('common.editItemA11y', { name: formatTalkTopic(topic) })}
        >
          <Ionicons name="create-outline" size={18} color={colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconButton}
          disabled={disabled}
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={t('common.deleteItemA11y', { name: formatTalkTopic(topic) })}
        >
          <Ionicons name="trash-outline" size={18} color={colors.error} />
        </TouchableOpacity>
      </View>
    );
  }

  const canSave = !disabled && draft.title.trim().length > 0;
  const save = async () => {
    const saved = await onSave({ number: draft.number ? Number(draft.number) : null, title: draft.title.trim() });
    if (saved) setDraft(null);
  };

  return (
    <View style={[styles.card, styles.editing]}>
      <View style={styles.fields}>
        <View style={styles.numberField}>
          <ThemedText style={styles.label}>{t('talkTopics.number')}</ThemedText>
          <TextInput
            style={styles.input}
            value={draft.number}
            onChangeText={(number) => setDraft({ ...draft, number: number.replace(/\D/g, '') })}
            keyboardType="number-pad"
            maxLength={3}
            editable={!disabled}
            accessibilityLabel={t('talkTopics.number')}
          />
        </View>
        <View style={styles.titleField}>
          <ThemedText style={styles.label}>{t('talkTopics.topicTitle')}</ThemedText>
          <TextInput
            style={styles.input}
            value={draft.title}
            onChangeText={(title) => setDraft({ ...draft, title })}
            maxLength={MAX_TALK_TOPIC_TITLE}
            editable={!disabled}
            autoFocus
            accessibilityLabel={t('talkTopics.topicTitle')}
          />
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity style={styles.button} disabled={disabled} onPress={() => setDraft(null)} accessibilityRole="button">
          <ThemedText style={styles.cancelText}>{t('common.cancel')}</ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.saveButton, !canSave && styles.disabled]}
          disabled={!canSave}
          onPress={() => void save()}
          accessibilityRole="button"
        >
          <ThemedText style={styles.saveText}>{t('talkTopics.save')}</ThemedText>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.surface,
      paddingLeft: 12,
      paddingVertical: 4,
      paddingRight: 4,
    },
    editing: { flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingVertical: 12, paddingRight: 12, borderColor: colors.primary },
    title: { flex: 1, color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
    iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    fields: { flexDirection: 'row', gap: 10 },
    numberField: { width: 76, gap: 6 },
    titleField: { flex: 1, gap: 6 },
    label: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    input: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      backgroundColor: colors.backgroundLight,
      color: colors.textPrimary,
      fontSize: 14,
      paddingHorizontal: 10,
    },
    actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
    button: { minHeight: 44, borderRadius: 9, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    saveButton: { backgroundColor: colors.primary },
    cancelText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
    saveText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
    disabled: { opacity: 0.6 },
  });
