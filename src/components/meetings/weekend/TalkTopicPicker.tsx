import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { formatTalkTopic } from '@/functions/src/shared/talk-topics';
import { SearchField } from '@/src/components/forms/SearchField';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import { useTalkTopics } from '@/src/modules/assignments/hooks/useTalkTopics';
import { filterTalkTopics } from '@/src/modules/assignments/utils/talk-topic-search';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type TalkTopicPickerProps = {
  disabled?: boolean;
  onSelect: (title: string) => void;
};

/** Botón que abre la lista de temas de la congregación; se lee solo al abrirla. */
export function TalkTopicPicker({ disabled, onSelect }: TalkTopicPickerProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { congregationId } = useUser();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { error, loading, topics } = useTalkTopics(congregationId, open);
  const visibleTopics = useMemo(() => filterTalkTopics(topics, search), [search, topics]);

  const close = () => {
    setOpen(false);
    setSearch('');
  };

  return (
    <>
      <TouchableOpacity style={styles.trigger} disabled={disabled} onPress={() => setOpen(true)} accessibilityRole="button">
        <Ionicons name="list-outline" size={16} color={colors.primary} />
        <ThemedText style={styles.triggerText}>{t('talkTopics.pick')}</ThemedText>
      </TouchableOpacity>
      <Modal accessibilityLabel={t('talkTopics.title')} visible={open} transparent animationType="slide" onRequestClose={close}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <ThemedText style={styles.title} accessibilityRole="header">{t('talkTopics.title')}</ThemedText>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {loading ? (
              <ActivityIndicator style={styles.message} color={colors.primary} accessibilityLabel={t('talkTopics.loading')} />
            ) : error ? (
              <ThemedText style={[styles.message, styles.error]} accessibilityRole="alert">{error}</ThemedText>
            ) : topics.length === 0 ? (
              <ThemedText style={styles.message}>{t('talkTopics.pickEmpty')}</ThemedText>
            ) : (
              <>
                <SearchField value={search} onChangeText={setSearch} placeholder={t('talkTopics.search')} autoFocus style={styles.search} />
                <FlatList
                  data={visibleTopics}
                  keyExtractor={(topic) => topic.id}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.list}
                  ListEmptyComponent={<ThemedText style={styles.message}>{t('talkTopics.noMatches')}</ThemedText>}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.row}
                      onPress={() => {
                        onSelect(item.title);
                        close();
                      }}
                      accessibilityRole="button"
                    >
                      <ThemedText style={styles.rowText}>{formatTalkTopic(item)}</ThemedText>
                    </TouchableOpacity>
                  )}
                />
              </>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const isWeb = Platform.OS === 'web';

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    trigger: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
    triggerText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
    backdrop: {
      flex: 1,
      justifyContent: isWeb ? 'center' : 'flex-end',
      alignItems: 'center',
      backgroundColor: 'rgba(15, 23, 42, 0.48)',
      padding: isWeb ? 24 : 0,
    },
    sheet: {
      width: '100%',
      maxWidth: 720,
      height: isWeb ? '82%' : '88%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderBottomLeftRadius: isWeb ? 20 : 0,
      borderBottomRightRadius: isWeb ? 20 : 0,
      overflow: 'hidden',
    },
    header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
    title: { flex: 1, color: colors.textPrimary, fontSize: 17, fontWeight: '800' },
    closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    search: { margin: 12 },
    list: { paddingHorizontal: 12, paddingBottom: 20 },
    row: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 10, paddingHorizontal: 6 },
    rowText: { color: colors.textPrimary, fontSize: 14 },
    message: { color: colors.textMuted, fontSize: 13, textAlign: 'center', padding: 24 },
    error: { color: colors.error },
  });
