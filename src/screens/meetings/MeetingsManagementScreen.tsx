import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Timestamp } from 'firebase/firestore';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { MeetingCard } from '@/src/components/cards/MeetingCard';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useMeetingsManagementPermission } from '@/src/hooks/use-meetings-management-permission';
import { useI18n } from '@/src/i18n/index';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import { setMeetingPublicationStatus } from '@/src/services/meetings/meeting-publish-service';
import { retryMeetingCleaningSync } from '@/src/services/meetings/manager-meetings-service';
import { deleteMeeting, getAllMeetings } from '@/src/services/meetings/meetings-service';
import { PrintListButton } from '@/src/modules/printing/components/PrintListButton';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { Meeting } from '@/src/types/meeting';
import { MeetingPublicationStatus } from '@/src/types/meeting/program';
import { isExpired } from '@/src/utils/dates/operational-window';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { canAssignMeetingParts } from '@/src/utils/permissions/permissions';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

const PUBLICATION_FILTERS: (MeetingPublicationStatus | 'all')[] = [
  'all',
  'draft',
  'awaiting_assignments',
  'published',
];

type MeetingListItem =
  | {
      kind: 'section';
      id: string;
      title: string;
      description?: string;
    }
  | {
      kind: 'meeting';
      id: string;
      meeting: Meeting;
      isPast: boolean;
    };

const getMeetingExpirationDate = (meeting: Meeting): Date =>
  (meeting.endDate ?? meeting.meetingDate ?? meeting.startDate).toDate();

export function MeetingsManagementScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { canManage, congregationId, loading: loadingPermission } = useMeetingsManagementPermission();
  const { appUser } = useUser();
  const canAssign = canAssignMeetingParts(appUser);
  const colors = useAppColors();
  const column = useContentColumn('detail');
  const createTarget = useTourTarget('meetingsManage.create');
  const filtersTarget = useTourTarget('meetingsManage.filters');
  const styles = createStyles(colors);

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [publicationFilter, setPublicationFilter] = useState<MeetingPublicationStatus | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingMeetingId, setDeletingMeetingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMeetings = useCallback(
    async (forceServer = false) => {
      if (!congregationId) {
        setMeetings([]);
        setError(t('meetings.management.noCongregation'));
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (!forceServer) setLoading(true);
      setError(null);

      try {
        const docs = await getAllMeetings(congregationId, { forceServer });
        setMeetings(docs);
      } catch (requestError) {
        setMeetings([]);
        setError(formatFirestoreError(requestError));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [congregationId, t]
  );

  const filteredMeetings = useMemo(() => {
    if (publicationFilter === 'all') {
      return meetings;
    }

    return meetings.filter((meeting) => meeting.publicationStatus === publicationFilter);
  }, [meetings, publicationFilter]);

  const listItems = useMemo<MeetingListItem[]>(() => {
    const activeMeetings: Meeting[] = [];
    const pastMeetings: Meeting[] = [];

    filteredMeetings.forEach((meeting) => {
      if (isExpired(getMeetingExpirationDate(meeting))) {
        pastMeetings.push(meeting);
      } else {
        activeMeetings.push(meeting);
      }
    });

    const items: MeetingListItem[] = [];

    if (activeMeetings.length > 0) {
      items.push({
        kind: 'section',
        id: 'section-active',
        title: t('meetings.management.upcoming'),
      });
      activeMeetings.forEach((meeting) => {
        items.push({ kind: 'meeting', id: meeting.id, meeting, isPast: false });
      });
    }

    if (pastMeetings.length > 0) {
      items.push({
        kind: 'section',
        id: 'section-past',
        title: t('meetings.management.past'),
        description: t('meetings.management.pastRetention'),
      });
      pastMeetings.forEach((meeting) => {
        items.push({ kind: 'meeting', id: meeting.id, meeting, isPast: true });
      });
    }

    return items;
  }, [filteredMeetings, t]);

  useFocusEffect(useCallback(() => {
    if (!canManage) return;
    void loadMeetings(false);
  }, [canManage, loadMeetings]));

  const onRefresh = async () => {
    setRefreshing(true);
    await loadMeetings(true);
  };

  const [retryingCleaning, setRetryingCleaning] = useState<string | null>(null);
  const retryCleaning = async (meetingId: string) => {
    if (!congregationId || retryingCleaning) return;
    setRetryingCleaning(meetingId);
    try {
      await retryMeetingCleaningSync(congregationId, meetingId);
      await onRefresh();
    } catch (requestError) {
      showAlert(t('meetings.cleaningSync.title'), formatFirestoreError(requestError));
    } finally {
      setRetryingCleaning(null);
    }
  };

  const togglePublication = async (meeting: Meeting) => {
    if (!congregationId) return;

    const nextStatus: MeetingPublicationStatus =
      meeting.publicationStatus === 'awaiting_assignments'
        ? 'published'
        : 'awaiting_assignments';

    try {
      const result = await setMeetingPublicationStatus({
        congregationId,
        meetingId: meeting.id,
        publicationStatus: nextStatus,
        ...(meeting.updatedAt instanceof Timestamp ? {
          expectedUpdatedAt: {
            seconds: meeting.updatedAt.seconds,
            nanoseconds: meeting.updatedAt.nanoseconds,
          },
        } : {}),
      });

      if (!result.ok) {
        showAlert(t('meetings.management.alert.validation'), formatFirestoreError(new Error(result.errors.join('\n'))));
        return;
      }

      showAlert(
        t('meetings.management.alert.success'),
        nextStatus === 'published'
          ? t('meetings.management.alert.published')
          : t('meetings.management.alert.sentToAssignments')
      );
      await onRefresh();
    } catch (requestError) {
      showAlert(t('common.error'), isFirebaseErrorCode(requestError, 'aborted')
        ? t('meetings.management.alert.conflict')
        : formatFirestoreError(requestError));
    }
  };

  const deleteMeetingWithConfirmation = async (meeting: Meeting) => {
    if (!congregationId || deletingMeetingId) return;

    const confirmed = await confirmAlert({
      title: t('meetings.management.alert.deleteTitle'),
      message: t('meetings.management.alert.deleteMessage'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (confirmed) await executeDeleteMeeting(meeting);
  };

  const executeDeleteMeeting = async (meeting: Meeting) => {
    if (!congregationId) return;

    setDeletingMeetingId(meeting.id);

    try {
      await deleteMeeting(congregationId, meeting.id);
      setMeetings((current) => current.filter((item) => item.id !== meeting.id));
      showAlert(t('meetings.management.alert.success'), t('meetings.management.alert.deleted'));
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    } finally {
      setDeletingMeetingId(null);
    }
  };

  if (loading || loadingPermission) return <LoadingState message={t('meetings.management.loading')} />;
  if (error) return <ErrorScreen title={t('meetings.management.title')} message={error} onRetry={onRefresh} />;

  return (
    <ScreenContainer scrollable={false} padded={false} width="detail">
      <FlatList
        data={listItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContent, column]}
        refreshing={refreshing}
        onRefresh={onRefresh}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <PageHeader
              title={t('meetings.management.title')}
              subtitle={t('meetings.management.subtitle')}
              showBack
              style={styles.header}
              actions={<PrintListButton list="midweek" />}
            />

            <View {...createTarget} style={styles.actionBar}>
              <TouchableOpacity style={styles.createButton} onPress={() => router.push('/(protected)/meetings/create?type=weekend' as never)} accessibilityRole="button">
                <Ionicons name="add-outline" size={16} color={colors.onPrimary} />
                <ThemedText style={styles.createButtonText}>
                  {t('meetings.management.action.newWeekend')}
                </ThemedText>
              </TouchableOpacity>
              <TouchableOpacity style={styles.createButton} onPress={() => router.push('/(protected)/meetings/create?type=midweek' as never)} accessibilityRole="button">
                <Ionicons name="add-outline" size={16} color={colors.onPrimary} />
                <ThemedText style={styles.createButtonText}>
                  {t('meetings.management.action.newMidweek')}
                </ThemedText>
              </TouchableOpacity>
            </View>

            <View {...filtersTarget} style={styles.filtersRow}>
              {PUBLICATION_FILTERS.map((filterOption) => (
                <TouchableOpacity
                  key={filterOption}
                  style={[styles.filterChip, publicationFilter === filterOption && styles.filterChipActive]}
                  onPress={() => setPublicationFilter(filterOption)}
                  accessibilityRole="button"
                  {...accessibilityStateProps({ selected: publicationFilter === filterOption })}
                >
                  <ThemedText style={[styles.filterChipText, publicationFilter === filterOption && styles.filterChipTextActive]}>
                    {filterOption === 'all'
                      ? t('meetings.management.filter.all')
                      : filterOption === 'draft'
                        ? t('meetings.management.filter.draft')
                        : filterOption === 'awaiting_assignments'
                          ? t('meetings.management.filter.awaitingAssignments')
                          : t('meetings.management.filter.published')}
                  </ThemedText>
                </TouchableOpacity>
              ))}
            </View>
          </>
        }
        renderItem={({ item }) => {
          if (item.kind === 'section') {
            return (
              <View style={styles.sectionHeading}>
                <ThemedText style={styles.sectionTitle} heading={2}>{item.title}</ThemedText>
                {item.description ? (
                  <ThemedText style={styles.sectionDescription}>{item.description}</ThemedText>
                ) : null}
              </View>
            );
          }

          const meeting = item.meeting;

          return (
            <View style={[styles.meetingWrap, item.isPast && styles.pastMeetingWrap]}>
              <MeetingCard meeting={meeting} muted={item.isPast} />
              {meeting.cleaningSyncPending ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  {...accessibilityStateProps({ busy: retryingCleaning === meeting.id, disabled: retryingCleaning !== null })}
                  disabled={retryingCleaning !== null}
                  style={styles.smallAction}
                  onPress={() => void retryCleaning(meeting.id)}
                >
                  <ThemedText style={styles.smallActionText}>{t('meetings.cleaningSync.retry')}</ThemedText>
                </TouchableOpacity>
              ) : null}
              <View style={[styles.meetingActions, item.isPast && styles.pastMeetingActions]}>
              <TouchableOpacity style={styles.smallAction} onPress={() => router.push(`/(protected)/meetings/${meeting.id}` as never)} accessibilityRole="button">
                <Ionicons name="eye-outline" size={15} color={colors.textPrimary} />
                <ThemedText style={styles.smallActionText}>
                  {t('meetings.management.row.view')}
                </ThemedText>
              </TouchableOpacity>
              <TouchableOpacity style={styles.smallAction} onPress={() => router.push(`/(protected)/meetings/edit/${meeting.id}` as never)} accessibilityRole="button">
                <Ionicons name="pencil-outline" size={15} color={colors.textPrimary} />
                <ThemedText style={styles.smallActionText}>
                  {t('meetings.management.row.edit')}
                </ThemedText>
              </TouchableOpacity>
              {canAssign && meeting.publicationStatus !== 'draft' ? (
                <TouchableOpacity
                  style={styles.smallAction}
                  onPress={() => router.push(`/(protected)/meetings/edit/${meeting.id}?source=assignments` as never)}
                  accessibilityRole="button"
                >
                  <Ionicons name="people-outline" size={15} color={colors.textPrimary} />
                  <ThemedText style={styles.smallActionText}>
                    {t('meetings.management.row.assignments')}
                  </ThemedText>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.publishAction} onPress={() => void togglePublication(meeting)} accessibilityRole="button">
                <Ionicons name={meeting.publicationStatus === 'published' ? 'close-circle-outline' : 'send-outline'} size={15} color={meeting.publicationStatus === 'published' ? colors.error : colors.successDark} />
                <ThemedText style={[styles.publishActionText, { color: meeting.publicationStatus === 'published' ? colors.error : colors.successDark }]}>
                  {meeting.publicationStatus === 'awaiting_assignments'
                    ? t('meetings.management.row.publish')
                    : t('meetings.management.row.sendToAssignments')}
                </ThemedText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteAction, deletingMeetingId === meeting.id && styles.actionDisabled]}
                onPress={() => void deleteMeetingWithConfirmation(meeting)}
                disabled={Boolean(deletingMeetingId)}
                accessibilityRole="button"
              >
                <Ionicons
                  name={deletingMeetingId === meeting.id ? 'hourglass-outline' : 'trash-outline'}
                  size={15}
                  color={colors.error}
                />
                <ThemedText style={styles.deleteActionText}>
                  {t('meetings.management.row.delete')}
                </ThemedText>
              </TouchableOpacity>
            </View>
          </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="calendar-outline"
              title={t('meetings.management.empty.title')}
              description={t('meetings.management.empty.description')}
            />
          </View>
        }
      />
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    listContent: { paddingHorizontal: 16, paddingBottom: 28, gap: 10 },
    header: { marginBottom: 14 },
    actionBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
    createButton: { flexGrow: 1, flexBasis: 280, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
    createButtonText: { color: colors.onPrimary, fontWeight: '800', fontSize: 13 },
    filtersRow: { flexDirection: 'row', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
    filterChip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.surface },
    filterChipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
    filterChipText: { fontSize: 12, color: colors.textMuted, fontWeight: '700' },
    filterChipTextActive: { color: colors.onPrimary },
    sectionHeading: { gap: 3, marginTop: 4, marginBottom: 2 },
    sectionTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '800' },
    sectionDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
    meetingWrap: { gap: 8 },
    pastMeetingWrap: { opacity: 0.92 },
    meetingActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
    pastMeetingActions: { opacity: 0.72 },
    smallAction: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.surface },
    smallActionText: { fontSize: 12, color: colors.textPrimary, fontWeight: '700' },
    publishAction: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.surface },
    publishActionText: { fontSize: 12, fontWeight: '800' },
    deleteAction: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: colors.error + '55', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.error + '10' },
    deleteActionText: { fontSize: 12, fontWeight: '800', color: colors.error },
    actionDisabled: { opacity: 0.55 },
    emptyWrap: { paddingTop: 18 },
  });
