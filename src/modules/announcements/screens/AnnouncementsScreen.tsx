import { useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { AnnouncementForm } from '@/src/modules/announcements/components/AnnouncementForm';
import { useAnnouncements } from '@/src/modules/announcements/hooks/useAnnouncements';
import { type Announcement, deleteAnnouncement } from '@/src/modules/announcements/services/announcements.service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

export function AnnouncementsScreen() {
  const colors = useAppColors();
  const column = useContentColumn('form');
  const styles = createStyles(colors);
  const { t, formatDateTime } = useI18n();
  const { announcements, canSend, congregationId, error, loading, reload } = useAnnouncements();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (loading) return <LoadingState message={t('announcements.loading')} />;
  if (!congregationId) return <ErrorScreen title={t('announcements.title')} message={t('dashboard.noCongregation')} />;
  if (error) return <ErrorScreen title={t('announcements.title')} message={error} onRetry={() => void reload()} />;

  const handleDelete = async ({ id, title }: Announcement) => {
    const confirmed = await confirmAlert({
      title: t('announcements.deleteTitle'),
      message: t('announcements.deleteMessage', { title }),
      confirmLabel: t('announcements.deleteAction'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!confirmed) return;
    setDeletingId(id);
    try {
      await deleteAnnouncement(id);
      await reload();
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    } finally {
      setDeletingId(null);
    }
  };

  const renderAnnouncement = ({ item }: { item: Announcement }) => (
    <View style={[styles.card, deletingId === item.id && styles.disabled]}>
      <View style={styles.cardHeader}>
        <ThemedText style={styles.cardTitle} heading={2}>{item.title}</ThemedText>
        {canSend ? (
          <TouchableOpacity
            style={styles.deleteButton}
            disabled={deletingId !== null}
            onPress={() => void handleDelete(item)}
            accessibilityRole="button"
            accessibilityLabel={t('announcements.deleteLabel', { title: item.title })}
          >
            <Ionicons name="trash-outline" size={18} color={colors.error} />
          </TouchableOpacity>
        ) : null}
      </View>
      <ThemedText style={styles.body} selectable>{item.body}</ThemedText>
      <ThemedText style={styles.meta}>
        {[item.createdByName && t('announcements.sentBy', { name: item.createdByName }), formatDateTime(item.createdAt)]
          .filter(Boolean).join(' · ')}
      </ThemedText>
    </View>
  );

  return (
    <ScreenContainer scrollable={false} padded={false} width="form">
      <PageHeader title={t('announcements.title')} subtitle={t('announcements.subtitle')} showBack />
      <FlatList
        data={announcements}
        keyExtractor={({ id }) => id}
        renderItem={renderAnnouncement}
        contentContainerStyle={[styles.content, column]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={canSend ? (
          <View style={styles.header}>
            <AnnouncementForm onSent={reload} />
            <ThemedText style={styles.sectionTitle} heading={2}>{t('announcements.listTitle')}</ThemedText>
          </View>
        ) : null}
        ListEmptyComponent={
          <EmptyState
            icon="megaphone-outline"
            title={t('announcements.emptyTitle')}
            description={t('announcements.emptyDescription')}
          />
        }
      />
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: { padding: 16, paddingBottom: 32 },
    header: { gap: 16, marginBottom: 10 },
    sectionTitle: { color: colors.textSecondary, fontSize: 16, fontWeight: '800' },
    card: {
      gap: 6,
      marginBottom: 10,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
    },
    disabled: { opacity: 0.6 },
    cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    cardTitle: { flex: 1, color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
    deleteButton: { width: 44, height: 44, marginTop: -8, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
    body: { color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
    meta: { color: colors.textMuted, fontSize: 12 },
  });
