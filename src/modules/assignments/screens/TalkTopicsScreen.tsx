import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

import { formatTalkTopic, parseTalkTopicLines, type TalkTopic } from '@/functions/src/shared/talk-topics';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { SearchField } from '@/src/components/forms/SearchField';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import { TalkTopicRow } from '@/src/modules/assignments/components/TalkTopicRow';
import { useTalkTopics } from '@/src/modules/assignments/hooks/useTalkTopics';
import { deleteTalkTopic, saveTalkTopics } from '@/src/modules/assignments/services/talk-topics.service';
import { filterTalkTopics } from '@/src/modules/assignments/utils/talk-topic-search';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { canManageOutgoingTalks } from '@/src/utils/permissions/permissions';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

export function TalkTopicsScreen() {
  const colors = useAppColors();
  const column = useContentColumn('detail');
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { appUser, congregationId, loadingProfile } = useUser();
  const canManage = canManageOutgoingTalks(appUser);
  const { error, loading, reload, setTopics, topics } = useTalkTopics(congregationId, canManage);
  const [newTopics, setNewTopics] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const visibleTopics = useMemo(() => filterTalkTopics(topics, search), [search, topics]);

  if (loadingProfile) return <LoadingState message={t('talkTopics.loading')} />;
  if (!congregationId) return <ErrorScreen title={t('talkTopics.title')} message={t('dashboard.noCongregation')} />;
  if (!canManage) return <ErrorScreen title={t('talkTopics.title')} message={t('talkTopics.noPermission')} />;
  if (loading) return <LoadingState message={t('talkTopics.loading')} />;
  if (error) return <ErrorScreen title={t('talkTopics.title')} message={error} onRetry={() => void reload()} />;

  const run = async (action: () => Promise<TalkTopic[]>): Promise<boolean> => {
    setBusy(true);
    try {
      setTopics(await action());
      return true;
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const parsedTopics = parseTalkTopicLines(newTopics);
  const canAdd = parsedTopics.length > 0 && !busy;
  const handleAdd = async () => {
    if (await run(() => saveTalkTopics(congregationId, parsedTopics))) setNewTopics('');
  };

  const handleDelete = async (topic: TalkTopic) => {
    const confirmed = await confirmAlert({
      title: t('talkTopics.deleteTitle'),
      message: t('talkTopics.deleteMessage', { topic: formatTalkTopic(topic) }),
      confirmLabel: t('talkTopics.deleteAction'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (confirmed) await run(() => deleteTalkTopic(congregationId, topic.id));
  };

  return (
    <ScreenContainer scrollable={false} padded={false} width="detail">
      <PageHeader title={t('talkTopics.title')} subtitle={t('talkTopics.subtitle')} showBack />
      <FlatList
        data={visibleTopics}
        keyExtractor={(topic) => topic.id}
        renderItem={({ item }) => (
          <TalkTopicRow
            topic={item}
            disabled={busy}
            onSave={(input) => run(() => saveTalkTopics(congregationId, [{ topicId: item.id, ...input }]))}
            onDelete={() => void handleDelete(item)}
          />
        )}
        contentContainerStyle={[styles.content, column]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.form}>
              <ThemedText style={styles.sectionTitle} heading={2}>{t('talkTopics.addTitle')}</ThemedText>
              <View style={styles.field}>
                <ThemedText style={styles.label}>{t('talkTopics.addLabel')}</ThemedText>
                <TextInput
                  style={styles.input}
                  value={newTopics}
                  onChangeText={setNewTopics}
                  multiline
                  editable={!busy}
                  placeholder={t('talkTopics.addPlaceholder')}
                  placeholderTextColor={colors.textDisabled}
                  accessibilityLabel={t('talkTopics.addLabel')}
                />
                <ThemedText style={styles.hint}>{t('talkTopics.addHint')}</ThemedText>
              </View>
              <TouchableOpacity
                style={[styles.primaryButton, !canAdd && styles.disabled]}
                disabled={!canAdd}
                onPress={() => void handleAdd()}
                accessibilityRole="button"
              >
                {busy
                  ? <ActivityIndicator color={colors.onPrimary} />
                  : <ThemedText style={styles.primaryText}>{t('talkTopics.add')}</ThemedText>}
              </TouchableOpacity>
            </View>
            {topics.length ? (
              <>
                <View style={styles.field}>
                  <ThemedText style={styles.sectionTitle} heading={2}>
                    {t('talkTopics.listTitle', { count: topics.length })}
                  </ThemedText>
                  <ThemedText style={styles.hint}>{t('talkTopics.editHint')}</ThemedText>
                </View>
                <SearchField value={search} onChangeText={setSearch} placeholder={t('talkTopics.search')} />
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={topics.length
          ? <ThemedText style={styles.hint}>{t('talkTopics.noMatches')}</ThemedText>
          : (
            <EmptyState
              icon="list-outline"
              title={t('talkTopics.emptyTitle')}
              description={t('talkTopics.emptyDescription')}
            />
          )}
      />
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: { padding: 16, paddingBottom: 32 },
    header: { gap: 14, marginBottom: 10 },
    form: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
      padding: 12,
      gap: 12,
    },
    field: { gap: 6 },
    sectionTitle: { color: colors.textSecondary, fontSize: 16, fontWeight: '800' },
    label: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    hint: { color: colors.textMuted, fontSize: 12 },
    input: {
      minHeight: 96,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      backgroundColor: colors.backgroundLight,
      color: colors.textPrimary,
      fontSize: 14,
      padding: 10,
      textAlignVertical: 'top',
    },
    primaryButton: { minHeight: 44, backgroundColor: colors.primary, borderRadius: 10, padding: 12, alignItems: 'center' },
    primaryText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
    disabled: { opacity: 0.6 },
  });
