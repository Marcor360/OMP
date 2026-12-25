import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, View, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { useI18n } from '@/src/i18n/index';

import { AssignmentCard } from '@/src/components/cards/AssignmentCard';
import { MeetingCard } from '@/src/components/cards/MeetingCard';
import { StatCard } from '@/src/components/cards/StatCard';
import { ErrorState } from '@/src/components/common/ErrorState';
import { LoadingState } from '@/src/components/common/LoadingState';
import { OmpWelcomeNotice } from '@/src/components/common/OmpWelcomeNotice';
import { useCardGrid } from '@/src/components/layout/content-width';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { NotificationsBadge } from '@/src/features/notifications/components/NotificationsBadge';
import { DashboardEventsSection } from '@/src/modules/events/components/DashboardEventsSection';
import { PlanningHealthCard, type PlanningHealthRoutes } from '@/src/components/dashboard/PlanningHealthCard';
import { useAuth } from '@/src/context/auth-context';
import { useUser } from '@/src/context/user-context';
import { getCongregationDisplayName } from '@/src/services/congregations/congregations-service';
import { getDashboardData } from '@/src/services/dashboard/dashboard-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { Assignment } from '@/src/types/assignment';
import { DashboardMetrics } from '@/src/types/dashboard';
import { Meeting } from '@/src/types/meeting';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import {
  canEditHospitalityAssignments,
  canManageAssignments,
  canManageCleaning,
  canManageEvents,
  canManageMeetings,
  canManageUsers,
  canViewUsers,
} from '@/src/utils/permissions/permissions';
// Módulo local: Contador de Horas de Predicación (sin Firebase)
import { FieldServiceDashboardCard } from '@/src/modules/field-service/components/FieldServiceDashboardCard';
import { useDocumentTitle } from '@/src/hooks/use-document-title';
import { useRefreshOnFocus } from '@/src/hooks/use-refresh-on-focus';
import { MyCleaningDashboardCard } from '@/src/modules/cleaning/components/MyCleaningDashboardCard';
import { MyOutgoingTalksCard } from '@/src/modules/assignments/components/MyOutgoingTalksCard';
import { useMyCleaningDashboard } from '@/src/modules/cleaning/hooks/use-my-cleaning-dashboard';
import { useEvents } from '@/src/hooks/use-events';
import { getWorkspaceAreas } from '@/src/utils/permissions/workspace-areas';

const getDashboardAssignmentKey = (assignment: Assignment, index: number): string => {
  const dueMillis = assignment.dueDate?.toMillis?.() ?? index;
  return `${assignment.meetingId ?? 'standalone'}:${assignment.id}:${dueMillis}:${index}`;
};

// Remount data-bearing content whenever the session or effective dashboard scope changes.
// In-flight work from the previous scope cannot paint the new user's dashboard.
export function DashboardScreen() {
  const { user } = useAuth();
  const { appUser, congregationId } = useUser();
  const scope = JSON.stringify([
    user?.uid ?? null, congregationId, appUser?.role ?? null,
    appUser?.cleaningGroupId ?? null, canManageUsers(appUser),
    canManageAssignments(appUser), canManageEvents(appUser),
    canManageCleaning(appUser), canViewUsers(appUser), canEditHospitalityAssignments(appUser),
  ]);
  return <DashboardContent key={scope} />;
}

function DashboardContent() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const {
    appUser,
    congregationId,
    loadingProfile,
    profileError,
  } = useUser();
  const colors = useAppColors();
  const greetingTarget = useTourTarget('home.greeting');
  const notificationsTarget = useTourTarget('home.notifications');
  const meetingsTarget = useTourTarget('home.meetings');
  const workspaceTarget = useTourTarget('home.workspace');
  const isCompact = width < 520;
  const isDesktop = Platform.OS === 'web' && width >= 1024;
  const styles = createStyles(colors, isCompact, isDesktop);
  const grid = useCardGrid(400);
  const { t } = useI18n();
  useDocumentTitle(t('tabs.home'));

  const [metrics, setMetrics] = useState<Partial<DashboardMetrics>>({});
  const [recentMeetings, setRecentMeetings] = useState<Meeting[]>([]);
  const [pendingAssignments, setPendingAssignments] = useState<Assignment[]>([]);
  const [congregationName, setCongregationName] = useState<string>(t('dashboard.noCongregation'));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [, setUsingSummary] = useState(true);

  const {
    summary: cleaningSummary,
    loading: cleaningLoading,
    error: cleaningError,
    refresh: refreshCleaningSummary,
  } = useMyCleaningDashboard({
    uid: user?.uid ?? null,
    congregationId,
    cleaningGroupId: appUser?.cleaningGroupId,
    cleaningGroupName: appUser?.cleaningGroupName,
    enabled: !loadingProfile,
  });

  const isAdmin = canManageUsers(appUser);
  const canManage = canManageAssignments(appUser);
  const canManageEventsFlag = canManageEvents(appUser);
  const canManageCleaningGroups = canManageCleaning(appUser);
  const canOpenUsers = canViewUsers(appUser);
  const role = appUser?.role ?? 'user';
  const isSupervisor = role === 'supervisor';
  const workspaceAreas = useMemo(() => getWorkspaceAreas(appUser), [appUser]);
  const canSeePlanningHealth = canManageMeetings(appUser) || canManage;
  const planningHealthRoutes = useMemo((): PlanningHealthRoutes => {
    const routeOf = (key: string) => workspaceAreas.find((area) => area.key === key)?.route;
    const fallback = routeOf('meetings') ?? routeOf('assignments') ?? '/(protected)/(tabs)/meetings';
    return {
      drafts: fallback,
      hospitalityDrafts: routeOf('hospitalityPlanner'),
      emptySlots: fallback,
      conflicts: routeOf('outgoingTalks') ?? fallback,
    };
  }, [workspaceAreas]);
  const [cardsReloadToken, setCardsReloadToken] = useState(0);
  const hasManagementWorkspace = role === 'admin' || isSupervisor || workspaceAreas.length > 0 || canManageEventsFlag;
  const roleLabel = t(role === 'admin' ? 'role.admin' : isSupervisor ? 'role.supervisor' : 'role.user');
  const {
    events,
    loading: eventsLoading,
    error: eventsError,
    refresh: refreshEvents,
    reload: reloadEvents,
  } = useEvents(congregationId, user?.uid ?? null);

  const loadingRef = React.useRef(false);

  const loadData = useCallback(async (forceServer = false) => {
    // Evitar llamadas concurrentes
    if (loadingRef.current) return;
    loadingRef.current = true;

    const uid = user?.uid;

    if (!uid) {
      setMetrics({});
      setRecentMeetings([]);
      setPendingAssignments([]);
      setError(t('dashboard.noActiveSession'));
      setLoading(false);
      setRefreshing(false);
      loadingRef.current = false;
      return;
    }

    if (!congregationId) {
      setMetrics({});
      setRecentMeetings([]);
      setPendingAssignments([]);
      setError(profileError ?? t('dashboard.noCongregationFound'));
      setLoading(false);
      setRefreshing(false);
      loadingRef.current = false;
      return;
    }

    try {
      setError(null);
      const dashboard = await getDashboardData({
        congregationId,
        uid,
        isAdmin,
        canManageAssignments: canManage,
        cleaningGroupId: appUser?.cleaningGroupId,
        forceServer,
      });

      setMetrics(dashboard.metrics);
      setRecentMeetings(dashboard.recentMeetings);
      setPendingAssignments(dashboard.pendingAssignments);
      setUsingSummary(dashboard.usedSummary);
    } catch (loadError) {
      setMetrics({});
      setRecentMeetings([]);
      setPendingAssignments([]);
      setUsingSummary(false);
      setError(formatFirestoreError(loadError));
    } finally {
      setLoading(false);
      setRefreshing(false);
      loadingRef.current = false;
    }
  // `isAdmin` y `canManage` se derivan de appUser. Incluir el perfil completo
  // mantiene la memoización correcta si cambia cualquiera de sus permisos.
  }, [appUser, canManage, congregationId, isAdmin, profileError, t, user?.uid]);

  useEffect(() => {
    if (loadingProfile) {
      return;
    }

    void loadData(true);
  }, [loadData, loadingProfile]);

  // Refresca datos cuando el usuario regresa a esta tab o la app vuelve al primer plano.
  // Regla: al cambiar de ventana/tab, intentar lectura desde servidor.
  const handleFocusRefresh = useCallback(() => {
    if (!loadingProfile) {
      void loadData(true);
      setCardsReloadToken((token) => token + 1);
      void refreshCleaningSummary();
      void reloadEvents();
    }
  }, [loadData, loadingProfile, refreshCleaningSummary, reloadEvents]);

  useRefreshOnFocus(handleFocusRefresh, true, {
    refreshOnAppActive: false,
    skipInitialFocus: false,
  });

  useEffect(() => {
    if (!congregationId) {
      setCongregationName(t('dashboard.noCongregation'));
      return;
    }

    let cancelled = false;

    getCongregationDisplayName(congregationId, { forceServer: true })
      .then((resolvedName) => {
        if (cancelled) return;
        setCongregationName(resolvedName);
      })
      .catch(() => {
        if (cancelled) return;
        setCongregationName(congregationId);
      });

    return () => {
      cancelled = true;
    };
  }, [congregationId, t]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadData(true);
    setCardsReloadToken((token) => token + 1);
    void refreshCleaningSummary();
    void refreshEvents();
  };

  if (loading || loadingProfile) return <LoadingState message={t('dashboard.loading')} />;
  if (error) return <ErrorState message={error} onRetry={() => void loadData(true)} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.greeting}>
        <View {...greetingTarget} style={styles.greetingMain}>
          <ThemedText style={styles.greetingLabel}>{t('dashboard.welcome')}</ThemedText>
          <View style={styles.rolePill}>
            <Ionicons name={role === 'admin' ? 'shield-checkmark-outline' : isSupervisor ? 'people-outline' : 'person-outline'} size={14} color={colors.primary} />
            <ThemedText style={styles.roleText}>{roleLabel}</ThemedText>
          </View>
          <ThemedText style={styles.greetingName} numberOfLines={1} heading={1}>
            {appUser?.displayName?.split(' ')[0] ?? t('dashboard.user')}
          </ThemedText>
          <View style={styles.congregationPill}>
            <Ionicons name="home-outline" size={14} color={colors.textMuted} />
            <ThemedText style={styles.congregationPillText} numberOfLines={1}>
              {congregationName}
            </ThemedText>
          </View>
        </View>

        <TouchableOpacity
          {...notificationsTarget}
          style={styles.notificationsButton}
          accessibilityRole="button"
          accessibilityLabel={t('settings.admin.notifications')}
          onPress={() => {
            router.push('/(protected)/notifications');
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="notifications-outline" size={18} color={colors.textPrimary} />
          <NotificationsBadge compact />
        </TouchableOpacity>
      </View>

      <OmpWelcomeNotice />

      {hasManagementWorkspace ? (
        <View {...workspaceTarget} style={styles.workspace}>
          <View style={styles.workspaceHeading}>
            <Ionicons name="grid-outline" size={20} color={colors.primary} />
            <ThemedText style={styles.workspaceTitle} heading={2}>{roleLabel}</ThemedText>
          </View>
          <View style={styles.workspaceActions}>
            {workspaceAreas.map((area) => (
              <TouchableOpacity
                key={area.key}
                testID={`workspace-area:${area.key}`}
                accessibilityRole="button"
                accessibilityHint={area.access === 'draft' ? t('dashboard.workspaceDraftOnly') : undefined}
                style={styles.workspaceAction}
                onPress={() => router.push(area.route)}
              >
                <Ionicons name={area.icon} size={22} color={colors.primary} />
                <ThemedText style={styles.workspaceActionText}>{t(area.labelKey)}</ThemedText>
                {area.access === 'draft' ? (
                  <ThemedText style={styles.workspaceActionBadge}>{t('dashboard.workspaceDraftOnly')}</ThemedText>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.personalWorkspace}>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText style={styles.sectionTitle} heading={2}>{t('dashboard.pendingAssignments')}</ThemedText>
          <TouchableOpacity
            onPress={() => {
              router.push('/(protected)/(tabs)/assignments');
            }}
            accessibilityRole="button"
          >
            <ThemedText style={styles.seeAll}>{t('dashboard.seeAll')}</ThemedText>
          </TouchableOpacity>
        </View>
        {pendingAssignments.length === 0 ? (
          <ThemedText style={styles.emptyText}>{t('dashboard.noPendingAssignments')}</ThemedText>
        ) : (
          <View style={grid.row}>
            {pendingAssignments.map((assignment, index) => (
              <View key={getDashboardAssignmentKey(assignment, index)} style={grid.cell}>
                <AssignmentCard assignment={assignment} />
              </View>
            ))}
          </View>
        )}
      </View>
        </View>
      )}

      {canSeePlanningHealth && congregationId ? (
        <PlanningHealthCard
          congregationId={congregationId}
          routes={planningHealthRoutes}
          reloadToken={cardsReloadToken}
        />
      ) : null}

      <View style={styles.statsGrid}>
        <View style={styles.statsRow}>
          <StatCard
            title={t('dashboard.assignments')}
            value={metrics.totalAssignments ?? 0}
            icon="checkmark-done-outline"
            color={colors.primary}
            onPress={() => router.push('/(protected)/(tabs)/assignments')}
          />
          <StatCard
            title={t('dashboard.pending')}
            value={metrics.pendingAssignments ?? 0}
            icon="time-outline"
            color={colors.warning}
            onPress={() => router.push('/(protected)/(tabs)/assignments')}
          />
        </View>

        {isAdmin && (
          <View style={styles.statsRow}>
            <StatCard
              title={t('dashboard.meetings')}
              value={metrics.totalMeetings ?? 0}
              icon="calendar-outline"
              color={colors.accent}
              onPress={() => router.push('/(protected)/(tabs)/meetings')}
            />
            <StatCard
              title={t('dashboard.users')}
              value={metrics.totalUsers ?? 0}
              icon="people-outline"
              color={colors.secondary}
              onPress={canOpenUsers ? () => router.push('/(protected)/(tabs)/users') : undefined}
            />
          </View>
        )}
      </View>

      {metrics.overdueAssignments ? (
        <View style={styles.alertBanner}>
          <Ionicons name="warning-outline" size={16} color={colors.error} />
          <ThemedText style={styles.alertText}>
            {t(metrics.overdueAssignments === 1 ? 'dashboard.overdueCount' : 'dashboard.overdueCount_plural', { count: metrics.overdueAssignments })}
          </ThemedText>
        </View>
      ) : null}

      <View style={styles.linksGrid}>
        {/* ── Contador de Horas de Predicación (solo precursores) ── */}
        <FieldServiceDashboardCard style={isDesktop && styles.linkCard} />

        <TouchableOpacity
          style={[styles.preachingCard, isDesktop && styles.linkCard]}
          onPress={() => {
            router.push('/(protected)/(tabs)/preaching');
          }}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <View style={styles.preachingIcon}>
            <Ionicons name="document-text-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.preachingText}>
            <ThemedText style={styles.preachingTitle}>{t('dashboard.preaching')}</ThemedText>
            <ThemedText style={styles.preachingSubtitle}>
              {t('dashboard.preachingSubtitle')}
            </ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textDisabled} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.preachingCard, isDesktop && styles.linkCard]}
          onPress={() => {
            router.push('/(protected)/organization-chart');
          }}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <View style={styles.preachingIcon}>
            <Ionicons name="git-network-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.preachingText}>
            <ThemedText style={styles.preachingTitle}>{t('dashboard.organizationChart')}</ThemedText>
            <ThemedText style={styles.preachingSubtitle}>
              {t('dashboard.organizationChartSubtitle')}
            </ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textDisabled} />
        </TouchableOpacity>
      </View>

      <DashboardEventsSection
        events={events}
        loading={eventsLoading}
        error={eventsError}
        canManage={canManageEventsFlag}
        congregationId={congregationId}
        onRefresh={refreshEvents}
      />

      {congregationId && user?.uid ? (
        <MyOutgoingTalksCard congregationId={congregationId} uid={user.uid} reloadToken={cardsReloadToken} />
      ) : null}

      <MyCleaningDashboardCard
        summary={cleaningSummary}
        loading={cleaningLoading}
        error={cleaningError}
        canOpenDetails={canManageCleaningGroups}
      />

      <View {...meetingsTarget} style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText style={styles.sectionTitle} heading={2}>{t('dashboard.upcomingMeetings')}</ThemedText>
          <TouchableOpacity
            onPress={() => {
              router.push('/(protected)/(tabs)/meetings');
            }}
            accessibilityRole="button"
          >
            <ThemedText style={styles.seeAll}>{t('dashboard.seeAll')}</ThemedText>
          </TouchableOpacity>
        </View>
        {recentMeetings.length === 0 ? (
          <ThemedText style={styles.emptyText}>{t('dashboard.noUpcomingMeetings')}</ThemedText>
        ) : (
          <View style={grid.row}>
            {recentMeetings.map((meeting) => (
              <View key={meeting.id} style={grid.cell}>
                <MeetingCard meeting={meeting} />
              </View>
            ))}
          </View>
        )}
      </View>

      {hasManagementWorkspace ? (
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText style={styles.sectionTitle} heading={2}>{t('dashboard.pendingAssignments')}</ThemedText>
          <TouchableOpacity
            onPress={() => {
              router.push('/(protected)/(tabs)/assignments');
            }}
            accessibilityRole="button"
          >
            <ThemedText style={styles.seeAll}>{t('dashboard.seeAll')}</ThemedText>
          </TouchableOpacity>
        </View>
        {pendingAssignments.length === 0 ? (
          <ThemedText style={styles.emptyText}>{t('dashboard.noPendingAssignments')}</ThemedText>
        ) : (
          <View style={grid.row}>
            {pendingAssignments.map((assignment, index) => (
              <View key={getDashboardAssignmentKey(assignment, index)} style={grid.cell}>
                <AssignmentCard assignment={assignment} />
              </View>
            ))}
          </View>
        )}
      </View>
      ) : null}
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet, isCompact: boolean, isDesktop: boolean) =>
  StyleSheet.create({
    greeting: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 12,
      marginBottom: isDesktop ? 24 : 20,
    },
    greetingMain: {
      flex: 1,
      minWidth: 0,
      paddingRight: 8,
    },
    greetingLabel: {
      fontSize: isCompact ? 13 : isDesktop ? 16 : 14,
      color: colors.textMuted,
    },
    greetingName: {
      fontSize: isCompact ? 22 : isDesktop ? 32 : 26,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    rolePill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      marginTop: 4,
    },
    roleText: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '700',
    },
    workspace: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 18,
      padding: isCompact ? 14 : 20,
      marginBottom: 16,
      gap: 12,
    },
    workspaceHeading: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    workspaceTitle: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 18,
    },
    workspaceActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    workspaceAction: {
      flexGrow: 1,
      flexBasis: isCompact ? 140 : '20%',
      minHeight: 76,
      padding: 12,
      gap: 6,
      borderRadius: 12,
      backgroundColor: colors.surfaceRaised,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
    },
    workspaceActionText: {
      color: colors.textPrimary,
      fontWeight: '600',
      fontSize: 14,
    },
    workspaceActionBadge: {
      color: colors.warning,
      fontWeight: '700',
      fontSize: 11,
    },
    personalWorkspace: {
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: isCompact ? 12 : 18,
      marginBottom: 16,
    },
    congregationPill: {
      marginTop: 8,
      alignSelf: 'flex-start',
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: isCompact ? 4 : 6,
    },
    congregationPillText: {
      fontSize: isCompact ? 12 : isDesktop ? 14 : 13,
      color: colors.textSecondary,
      fontWeight: '600',
      flexShrink: 1,
    },
    notificationsButton: {
      minWidth: isDesktop ? 48 : 42,
      height: isDesktop ? 48 : 42,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: 8,
    },
    statsGrid: {
      flexDirection: isDesktop ? 'row' : 'column',
      columnGap: 16,
    },
    linksGrid: {
      flexDirection: isDesktop ? 'row' : 'column',
      columnGap: 16,
    },
    linkCard: {
      flex: 1,
    },
    statsRow: {
      flex: isDesktop ? 1 : undefined,
      flexDirection: 'row',
      gap: isDesktop ? 16 : 12,
      marginBottom: isDesktop ? 16 : 12,
    },
    alertBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.error + '22',
      borderRadius: 10,
      padding: 12,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.error + '44',
    },
    alertText: {
      color: colors.error,
      fontSize: 13,
      fontWeight: '600',
    },
    preachingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: isDesktop ? 18 : 14,
      marginBottom: 16,
    },
    preachingIcon: {
      width: 42,
      height: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary + '18',
    },
    preachingText: {
      flex: 1,
      minWidth: 0,
    },
    preachingTitle: {
      fontSize: isDesktop ? 17 : 15,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    preachingSubtitle: {
      fontSize: isDesktop ? 14 : 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    section: {
      marginTop: 8,
      marginBottom: 16,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    sectionTitle: {
      fontSize: isDesktop ? 18 : 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    seeAll: {
      fontSize: isDesktop ? 14 : 13,
      color: colors.primary,
      fontWeight: '600',
    },
    emptyText: {
      fontSize: isDesktop ? 14 : 13,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: 16,
    },
  });

