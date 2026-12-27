import React, { useCallback } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useCongregationName } from '@/src/hooks/use-congregation-name';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { ErrorState } from '@/src/components/common/ErrorState';
import { LoadingState } from '@/src/components/common/LoadingState';
import { CardGridList } from '@/src/components/layout/CardGridList';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { AssignmentCard } from '@/src/modules/assignments/components/AssignmentCard';
import { AssignmentMonthPicker } from '@/src/modules/assignments/components/AssignmentMonthPicker';
import { AssignmentSummaryCards } from '@/src/modules/assignments/components/AssignmentSummaryCards';
import { AssignmentTabs } from '@/src/modules/assignments/components/AssignmentTabs';
import { PendingAssignmentPanel } from '@/src/modules/assignments/components/PendingAssignmentPanel';
import { useAssignmentFilters } from '@/src/modules/assignments/hooks/useAssignmentFilters';
import { useAssignments } from '@/src/modules/assignments/hooks/useAssignments';
import {
  Assignment,
} from '@/src/modules/assignments/types/assignment.types';
import { PrintListButton } from '@/src/modules/printing/components/PrintListButton';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { useUser } from '@/src/context/user-context';
import {
  canManageAssignments,
  canManageHospitalityMicrophones,
  canManageOutgoingTalks,
} from '@/src/utils/permissions/permissions';

/** Ancho mínimo para que el título y todos los accesos quepan en una sola fila. */
const ACTIONS_ROW_MIN_WIDTH = 1280;

const layout = StyleSheet.create({
  cardRow: { paddingHorizontal: 16 },
});

export function AssignmentsScreen() {
  const router = useRouter();
  const colors = useAppColors();
  const readersTarget = useTourTarget('assignments.readers');
  const reviewTarget = useTourTarget('assignments.review');
  const createTarget = useTourTarget('assignments.create');
  const styles = createStyles(colors);
  const { appUser, congregationId, loadingProfile, profileError, uid } = useUser();
  const { t } = useI18n();
  const congregationName = useCongregationName(congregationId);
  const showOutgoingTalks = canManageOutgoingTalks(appUser);
  const canManageHospitality = canManageHospitalityMicrophones(appUser);
  const canCreateAssignments = canManageAssignments(appUser);

  const {
    activeTab,
    filters,
    month,
    setMonth,
    setCategory,
  } = useAssignmentFilters(congregationId ?? '');

  const {
    assignments,
    summary,
    loading,
    refreshing,
    error,
    partialError,
    retryFailed,
    onRefresh,
    reload,
  } = useAssignments({
    congregationId,
    filters,
    uid,
    cleaningGroupId: appUser?.cleaningGroupId,
    cleaningGroupName: appUser?.cleaningGroupName,
  });

  const openDetail = useCallback(
    (assignment: Assignment) => {
      const queryParts = [`source=${encodeURIComponent(assignment.source)}`];

      if (assignment.meetingId) {
        queryParts.push(`meetingId=${encodeURIComponent(assignment.meetingId)}`);
      }

      const query = queryParts.join('&');
      router.push(`/(protected)/assignments/${encodeURIComponent(assignment.id)}?${query}` as never);
    },
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: Assignment }) => (
      <AssignmentCard assignment={item} congregationName={congregationName} onPress={() => openDetail(item)} />
    ),
    [congregationName, openDetail]
  );

  const keyExtractor = useCallback((item: Assignment) => item.sourceKey, []);

  if (loadingProfile) {
    return <LoadingState message={t('assignments.loadingProfile')} />;
  }

  if (!congregationId) {
    return <ErrorScreen title={t('dashboard.assignments')} message={profileError ?? t('assignments.noActiveCongregationConsult')} />;
  }

  return (
    <ScreenContainer scrollable={false} padded={false}>
      <PageHeader
        title={t('dashboard.assignments')}
        subtitle={t('assignments.listSubtitle')}
        showBack
        stackActionsBelow={ACTIONS_ROW_MIN_WIDTH}
        actions={
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.createButton}
              onPress={() => router.push('/(protected)/assignments/unavailability' as never)}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Ionicons name="airplane-outline" size={16} color={colors.primary} />
              <ThemedText style={styles.createButtonText}>{t('unavailability.title')}</ThemedText>
            </TouchableOpacity>
            {showOutgoingTalks ? (
              <TouchableOpacity
                style={styles.createButton}
                onPress={() => router.push('/(protected)/assignments/outgoing-talks' as never)}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Ionicons name="exit-outline" size={16} color={colors.primary} />
                <ThemedText style={styles.createButtonText}>{t('assignments.btnOutgoingTalks')}</ThemedText>
              </TouchableOpacity>
            ) : null}
            {canManageHospitality ? (
              <TouchableOpacity
                style={styles.createButton}
                onPress={() => router.push('/(protected)/assignments/hospitality-microphones' as never)}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                <ThemedText style={styles.createButtonText}>{t('assignments.btnPlan')}</ThemedText>
              </TouchableOpacity>
            ) : null}
            <PrintListButton list="attendants" />
            <TouchableOpacity
              {...readersTarget}
              style={styles.createButton}
              onPress={() => router.push('/(protected)/assignments/readers' as never)}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Ionicons name="book-outline" size={16} color={colors.primary} />
              <ThemedText style={styles.createButtonText}>{t('assignments.btnReaders')}</ThemedText>
            </TouchableOpacity>
            {canCreateAssignments ? (
              <TouchableOpacity
                {...reviewTarget}
                accessibilityRole="button"
                style={styles.createButton}
                onPress={() => router.push('/(protected)/assignments/review' as never)}
              >
                <Ionicons name="search-outline" size={16} color={colors.primary} />
                <ThemedText style={styles.createButtonText}>{t('meetings.workReview.duplicates')}</ThemedText>
              </TouchableOpacity>
            ) : null}
            {canCreateAssignments ? (
              <TouchableOpacity
                {...createTarget}
                style={styles.createButton}
                onPress={() => router.push('/(protected)/assignments/create' as never)}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Ionicons name="add" size={16} color={colors.primary} />
                <ThemedText style={styles.createButtonText}>{t('assignments.btnNew')}</ThemedText>
              </TouchableOpacity>
            ) : null}
          </View>
        }
      />

      <CardGridList
        minCardWidth={400}
        rowStyle={layout.cardRow}
        data={assignments}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <>
            {canCreateAssignments && uid ? <PendingAssignmentPanel
              key={JSON.stringify([uid, congregationId])}
              uid={uid}
              congregationId={congregationId}
              onSaved={() => void reload(true)}
            /> : null}
            {partialError ? (
              <View style={styles.counterRow}>
                <ThemedText accessibilityRole="alert">{t('assignments.partialLoad')}</ThemedText>
                <TouchableOpacity accessibilityRole="button" disabled={refreshing} onPress={() => void retryFailed()}>
                  <ThemedText style={styles.createButtonText}>{t('assignments.retryPartialLoad')}</ThemedText>
                </TouchableOpacity>
              </View>
            ) : null}
            <AssignmentMonthPicker month={month} onChange={setMonth} />
            <AssignmentSummaryCards
              summary={summary}
              activeTab={activeTab}
              onSelect={setCategory}
            />

            <AssignmentTabs activeTab={activeTab} onChange={setCategory} />

            {loading ? null : <View style={styles.counterRow}>
              <View style={styles.counterPill}>
                <View style={styles.counterDot} />
                <ThemedText style={styles.counterText}>
                  {t(assignments.length === 1 ? 'assignments.resultCount' : 'assignments.resultCount_plural', { count: assignments.length, category: t(`assignments.categories.${activeTab}`).toLowerCase() })}
                </ThemedText>
              </View>
            </View>}
          </>
        }
        ListEmptyComponent={loading ? <LoadingState message={t('assignments.loadingAssignments')} /> : error ? <ErrorState message={error} onRetry={() => void reload(true)} /> : partialError ? undefined :
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="list-outline"
              title={t(activeTab === 'all' ? 'assignments.emptyTitle' : 'assignments.emptyFilterTitle')}
              description={t(activeTab === 'all' ? 'assignments.emptyDesc' : 'assignments.emptyFilterDesc')}
            />
          </View>
        }
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={8}
      />
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    listContent: {
      paddingBottom: 28,
    },
    separator: {
      height: 10,
    },
    actionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    counterRow: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 8,
    },
    counterPill: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceRaised,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 8,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      alignSelf: 'flex-start',
    },
    counterDot: {
      width: 8,
      height: 8,
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    counterText: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    createButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: colors.primary + '66',
      backgroundColor: colors.primary + '1A',
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    createButtonText: {
      color: colors.primary,
      fontWeight: '700',
      fontSize: 12,
    },
    emptyWrap: {
      minHeight: 260,
      paddingTop: 8,
    },
  });
