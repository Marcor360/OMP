import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { MidweekMeetingCard } from '@/src/components/cards/MidweekMeetingCard';
import { useI18n } from '@/src/i18n/index';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { CardGridList } from '@/src/components/layout/CardGridList';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useMeetingsManagementPermission } from '@/src/hooks/use-meetings-management-permission';
import {
  MidweekMeeting,
  getMidweekMeetingsByWeek,
} from '@/src/services/meetings/midweek-meetings-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import {
  MeetingDisplayState,
  resolveMeetingDisplayState,
} from '@/src/types/meeting';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { formatWeekLabel, getWeekEnd, getWeekStart, moveWeek } from '@/src/utils/dates/week-range';
import { getErrorText } from '@/src/utils/errors/error-text';

type StateFilter = MeetingDisplayState | 'all';

const STATE_FILTERS: StateFilter[] = ['all', 'in_progress', 'scheduled'];

export function MidweekMeetingsListScreen() {
  const router = useRouter();
  const { canReadDrafts, congregationId, loading: permLoading, canManage } = useMeetingsManagementPermission(false);
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();

  const [meetings, setMeetings] = useState<MidweekMeeting[]>([]);
  const [filter, setFilter] = useState<StateFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState<Date>(() => getWeekStart(new Date()));
  const weekEnd = useMemo(() => getWeekEnd(weekStart), [weekStart]);
  const weekLabel = useMemo(() => formatWeekLabel(weekStart, weekEnd), [weekEnd, weekStart]);

  const loadMeetings = useCallback(async (forceServer = false) => {
    if (permLoading) return;

    if (!congregationId) {
      setError(getErrorText('SES-004'));
      setLoading(false);
      return;
    }

    setError(null);
    if (!forceServer) {
      setLoading(true);
    }

    try {
      const docs = await getMidweekMeetingsByWeek(congregationId, weekStart, weekEnd, {
        forceServer,
        maxItems: 60,
        publishedOnly: !canReadDrafts,
      });
      setMeetings(docs);
      setError(null);
    } catch (requestError) {
      setError(formatFirestoreError(requestError));
      setMeetings([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canReadDrafts, congregationId, permLoading, weekEnd, weekStart]);

  useEffect(() => {
    void loadMeetings(false);
  }, [loadMeetings]);

  const filteredMeetings = useMemo(
    () =>
      filter === 'all'
        ? meetings
        : meetings.filter((meeting) => resolveMeetingDisplayState(meeting.publicationStatus) === filter),
    [filter, meetings]
  );

  const onRefresh = async () => {
    if (!congregationId) return;

    setRefreshing(true);
    await loadMeetings(true);
  };

  const goToPreviousWeek = () => {
    setWeekStart((current) => moveWeek(current, -1));
  };

  const goToNextWeek = () => {
    setWeekStart((current) => moveWeek(current, 1));
  };

  const goToCurrentWeek = () => {
    setWeekStart(getWeekStart(new Date()));
  };

  if (loading || permLoading) {
    return <LoadingState message={t('meetings.midweekList.loading')} />;
  }

  if (error) {
    return <ErrorScreen title={t('meetings.midweekList.title')} message={error} onRetry={onRefresh} />;
  }

  const listHeader = (
    <>
      <PageHeader title={t('meetings.midweekList.title')} subtitle={t('meeting.type.midweek')} showBack />

      <View style={styles.toolbar}>
        <ThemedText style={styles.count}>
          {t('meetings.midweekList.count', { count: filteredMeetings.length })}
        </ThemedText>

        {canManage ? (
          <View style={styles.toolbarActions}>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => router.push('/(protected)/meetings/create?type=midweek' as never)}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={18} color={colors.onPrimary} />
              <ThemedText style={styles.addButtonText}>{t('meetings.management.action.newMidweek')}</ThemedText>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <View style={styles.weekNavRow}>
        <TouchableOpacity style={styles.weekNavButton} onPress={goToPreviousWeek} activeOpacity={0.8} accessibilityRole="button">
          <Ionicons name="chevron-back-outline" size={16} color={colors.textMuted} />
          <ThemedText style={styles.weekNavButtonText}>{t('meetings.midweekList.previous')}</ThemedText>
        </TouchableOpacity>

        <TouchableOpacity style={styles.weekCurrentButton} onPress={goToCurrentWeek} activeOpacity={0.8} accessibilityRole="button">
          <ThemedText style={styles.weekCurrentText}>{weekLabel}</ThemedText>
        </TouchableOpacity>

        <TouchableOpacity style={styles.weekNavButton} onPress={goToNextWeek} activeOpacity={0.8} accessibilityRole="button">
          <ThemedText style={styles.weekNavButtonText}>{t('meetings.midweekList.next')}</ThemedText>
          <Ionicons name="chevron-forward-outline" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        {STATE_FILTERS.map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.filterChip, filter === item && styles.filterChipActive]}
            onPress={() => setFilter(item)}
            activeOpacity={0.8}
            accessibilityRole="button"
            {...accessibilityStateProps({ selected: filter === item })}
          >
            <ThemedText style={[styles.filterText, filter === item && styles.filterTextActive]}>
              {t(`meetings.midweekList.filter.${item}`)}
            </ThemedText>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );

  return (
    <ScreenContainer scrollable={false} padded={false}>
      <CardGridList
        minCardWidth={400}
        rowStyle={styles.cardRow}
        data={filteredMeetings}
        keyExtractor={(meeting) => meeting.id}
        renderItem={({ item }) => (
          <MidweekMeetingCard meeting={item} />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.listContent}
        refreshing={refreshing}
        onRefresh={onRefresh}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="book-outline"
              title={t('meetings.midweekList.emptyTitle')}
              description={t(`meetings.midweekList.empty.${filter}`)}
              actionLabel={canManage ? t('forms.midweekMeeting.createAction') : undefined}
              onAction={
                canManage ? () => router.push('/(protected)/meetings/create?type=midweek' as never) : undefined
              }
            />
          </View>
        }
      />
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    toolbar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 10,
    },
    count: { fontSize: 13, color: colors.textMuted },
    toolbarActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
    },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
    },
    addButtonText: { color: colors.onPrimary, fontWeight: '700', fontSize: 13 },
    weekNavRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 8,
    },
    weekNavButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    weekNavButtonText: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    weekCurrentButton: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.primary + '55',
      backgroundColor: colors.primary + '12',
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    weekCurrentText: {
      color: colors.primary,
      fontWeight: '700',
      fontSize: 12,
    },
    filterRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 8,
      marginBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      flexWrap: 'wrap',
    },
    filterChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 100,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    filterChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    filterText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    filterTextActive: { color: colors.onPrimary },
    listContent: {
      paddingBottom: 32,
    },
    cardRow: {
      paddingHorizontal: 16,
    },
    separator: {
      height: 10,
    },
    emptyWrap: {
      paddingTop: 16,
      paddingHorizontal: 16,
    },
  });
