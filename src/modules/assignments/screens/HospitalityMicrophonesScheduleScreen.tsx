import { TourScrollView } from '@/src/features/guided-tour/components/TourScrollView';
import { useUser } from '@/src/context/user-context';
import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';

import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { HospitalityMeetingCard } from '@/src/modules/assignments/components/HospitalityMeetingCard';
import { HospitalityRoleGrid } from '@/src/modules/assignments/components/HospitalityRoleGrid';
import { HospitalityScheduleFooter } from '@/src/modules/assignments/components/HospitalityScheduleFooter';
import { HospitalityScheduleSetup } from '@/src/modules/assignments/components/HospitalityScheduleSetup';
import { PlanningMonthsPanel } from '@/src/modules/assignments/components/PlanningMonthsPanel';
import { UserPickerModal } from '@/src/modules/assignments/components/UserPickerModal';
import { VacancySummary } from '@/src/modules/assignments/components/VacancySummary';
import { useHospitalityScheduleBuilder, WEEKDAYS } from '@/src/modules/assignments/hooks/useHospitalityScheduleBuilder';
import { filterEligibleUsers } from '@/src/modules/assignments/utils/hospitality-eligibility';
import { PrintListButton } from '@/src/modules/printing/components/PrintListButton';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { canViewUsers } from '@/src/utils/permissions/permissions';

export function HospitalityMicrophonesScheduleScreen() {
  const { uid, congregationId } = useUser();
  return <PlannerScreen key={JSON.stringify([uid, congregationId])} />;
}

function PlannerScreen() {
  const colors = useAppColors();
  const column = useContentColumn('list');
  const styles = createStyles(colors);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const [expandedMeetingId, setExpandedMeetingId] = useState<string | null>(null);
  const { appUser } = useUser();
  const builder = useHospitalityScheduleBuilder();
  const { auth, state, setup, progress, picker, actions, helpers, t } = builder;
  const busy = state.saving || state.publishing || state.generatingMeetings || state.substituting || state.archiving;
  const hasEligibleUsers = useMemo(
    () => builder.users.some((user) => user.isElder || user.isMinisterialServant),
    [builder.users]
  );

  if (auth.loadingProfile || state.loading) {
    return <LoadingState message={t('hospitality.scheduleLoading')} />;
  }
  if (!auth.congregationId) {
    return <ErrorScreen title={t('hospitality.scheduleTitle')} message={auth.profileError ?? t('dashboard.noCongregation')} />;
  }
  if (!auth.canEdit) {
    return <ErrorScreen denied title={t('hospitality.scheduleTitle')} message={t('hospitality.scheduleNoPermission')} />;
  }
  if (state.error) {
    return <ErrorScreen title={t('hospitality.scheduleTitle')} message={state.error} onRetry={() => void actions.reload()} />;
  }

  const openProfiles = canViewUsers(appUser) ? () => router.push('/(protected)/(tabs)/users') : undefined;
  const roleLabel = (roleKey: Parameters<typeof helpers.cellConflict>[1]) =>
    t(`hospitality.roles.${roleKey}`);

  return (
    <ScreenContainer scrollable={false} padded={false}>
      <PageHeader
        title={t('hospitality.scheduleTitle')}
        subtitle={t('hospitality.scheduleSubtitle')}
        showBack
        actions={<PrintListButton list="attendants" />}
      />
      <TourScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, column]}>
        <View style={styles.content}>
          <HospitalityScheduleSetup
            title={setup.title}
            startDate={setup.startDate}
            endDate={setup.endDate}
            midweekDay={setup.midweekDay}
            weekendDay={setup.weekendDay}
            optionalRoles={setup.optionalRoles}
            schedules={builder.schedules}
            selectedScheduleId={builder.selectedSchedule?.id}
            busy={busy}
            canEdit={auth.canEdit}
            canPublish={auth.canPublish}
            generating={state.generatingMeetings}
            labels={{
              workList: t('hospitality.scheduleWorkList'),
              titlePlaceholder: t('hospitality.scheduleTitlePlaceholder'),
              microphoneThree: t('hospitality.scheduleUseMicrophoneThree'),
              attendantExtra: t('hospitality.scheduleUseAttendantExtra'),
              midweekDay: t('hospitality.scheduleMidweekDay'),
              weekendDay: t('hospitality.scheduleWeekendDay'),
              generate: t('hospitality.monthsOpen'),
              generating: t('hospitality.scheduleGeneratingMeetings'),
              load: t('hospitality.autoLoadMeetings'),
              published: t('hospitality.scheduleStatusPublished'),
              draft: t('hospitality.scheduleStatusDraft'),
              archive: t('hospitality.scheduleArchive'),
              archiveConfirmTitle: t('hospitality.scheduleArchiveConfirmTitle'),
              archiveDraftConfirm: t('hospitality.scheduleArchiveDraftConfirm'),
              archivePublishedConfirm: t('hospitality.scheduleArchivePublishedConfirm'),
              archiveConfirmAction: t('hospitality.scheduleArchiveConfirmAction'),
              cancel: t('common.cancel'),
              startDate: t('hospitality.scheduleStartDate'),
              endDate: t('hospitality.scheduleEndDate'),
            }}
            weekdayLabel={(weekday) => t(`hospitality.weekdays.${weekday}`)}
            onTitleChange={setup.setTitle}
            onStartDateChange={setup.setStartDate}
            onEndDateChange={setup.setEndDate}
            onMidweekDayChange={setup.setMidweekDay}
            onWeekendDayChange={setup.setWeekendDay}
            onOptionalRolesChange={setup.setOptionalRoles}
            onGenerate={() => void actions.reviewMonths()}
            onLoad={() => void actions.loadMeetings()}
            onOpenSchedule={(schedule) => void actions.openSchedule(schedule)}
            onArchiveSchedule={actions.archiveSchedule}
          />

          {builder.months.visible ? (
            <PlanningMonthsPanel
              months={builder.months.items}
              midweekDay={t(`hospitality.weekdays.${WEEKDAYS[setup.midweekDay]}`)}
              weekendDay={t(`hospitality.weekdays.${WEEKDAYS[setup.weekendDay]}`)}
              busy={busy}
              onCreate={(months) => void actions.createMonths(months)}
              onReview={() => router.push('/(protected)/meetings/manage')}
              onDismiss={actions.dismissMonths}
            />
          ) : null}

          {state.draftNotice ? <ThemedText accessibilityLiveRegion="polite">{state.draftNotice}</ThemedText> : null}
          {builder.rows.length > 0 && !state.isPublishedView && (
            <View style={styles.vacancyPanel}>
              <TouchableOpacity accessibilityRole="button" disabled={busy || !progress.missingAssignments} style={styles.eligibilityButton} onPress={actions.fillVacancies}>
                <ThemedText style={styles.eligibilityButtonText}>{t(progress.missingAssignments ? 'hospitality.fillVacancies' : 'hospitality.allFilled')}</ThemedText>
              </TouchableOpacity>
              {progress.missingAssignments > 0 && <ThemedText>{t('hospitality.fillHelp')}</ThemedText>}
              {progress.automaticCount > 0 && (
                <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.eligibilityButton} onPress={actions.redoAutomatic}>
                  <ThemedText style={styles.eligibilityButtonText}>{t('hospitality.redoAutomatic', { count: progress.automaticCount })}</ThemedText>
                </TouchableOpacity>
              )}
              <VacancySummary
                vacancies={progress.vacancies}
                formatDate={helpers.compactDate}
                onOpenProfiles={openProfiles}
              />
            </View>
          )}
          {!hasEligibleUsers ? (
            <View style={styles.eligibilityBanner} accessibilityRole="alert">
              <Ionicons name="information-circle-outline" size={22} color={colors.warning} />
              <View style={styles.eligibilityCopy}>
                <ThemedText style={styles.eligibilityTitle}>{t('hospitality.eligibilityBannerTitle')}</ThemedText>
                <ThemedText style={styles.eligibilityText}>{t('hospitality.eligibilityBannerMessage')}</ThemedText>
              </View>
              {openProfiles ? (
                <TouchableOpacity style={styles.eligibilityButton} onPress={openProfiles} accessibilityRole="button">
                  <ThemedText style={styles.eligibilityButtonText}>{t('hospitality.eligibilityBannerAction')}</ThemedText>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {builder.rows.length === 0 && builder.months.visible ? null : builder.rows.length === 0 ? (
            <EmptyState icon="calendar-clear-outline" title={t('hospitality.scheduleEmptyTitle')} description={t('hospitality.scheduleEmptyDesc')} />
          ) : isDesktop ? (
            <HospitalityRoleGrid
              weeks={builder.weekGroups}
              optionalRoles={setup.optionalRoles}
              usersById={builder.usersById}
              published={state.isPublishedView}
              disabled={busy || (state.isPublishedView && !auth.canPublish)}
              dateColumnLabel={t('hospitality.gridMeeting')}
              readerLabel={t('hospitality.gridReader')}
              unassignedLabel={t('hospitality.scheduleUnassigned')}
              awaitingLabel={t('hospitality.awaitingAssignment')}
              formatDate={helpers.compactDate}
              roleLabel={roleLabel}
              conflictFor={helpers.cellConflict}
              choiceReasonFor={helpers.choiceReason}
              onSelectRole={picker.open}
            />
          ) : (
            <View style={styles.cards}>
              {builder.weekGroups.map((week) => (
                <View key={week.key} style={styles.weekBlock}>
                  <View style={styles.weekSeparator}>
                    <PageHeaderText value={week.label} color={colors.primary} />
                  </View>
                  {week.rows.map((row) => (
                    <HospitalityMeetingCard
                      key={row.meetingId}
                      row={row}
                      optionalRoles={setup.optionalRoles}
                      usersById={builder.usersById}
                      expanded={expandedMeetingId === row.meetingId}
                      published={state.isPublishedView}
                      disabled={busy || (state.isPublishedView && !auth.canPublish)}
                      midweekLabel={t('hospitality.scheduleMidweek')}
                      weekendLabel={t('hospitality.scheduleWeekend')}
                      unassignedLabel={t('hospitality.scheduleUnassigned')}
                      awaitingLabel={t('hospitality.awaitingAssignment')}
                      substituteLabel={t('hospitality.substitute')}
                      formatDate={helpers.compactDate}
                      roleLabel={roleLabel}
                      conflictFor={helpers.cellConflict}
                      choiceReasonFor={helpers.choiceReason}
                      onToggle={() => setExpandedMeetingId((current) => current === row.meetingId ? null : row.meetingId)}
                      onSelectRole={picker.open}
                    />
                  ))}
                </View>
              ))}
            </View>
          )}
        </View>
      </TourScrollView>

      <HospitalityScheduleFooter
        complete={progress.completeMeetings}
        total={progress.totalMeetings}
        missing={progress.missingAssignments}
        busy={busy}
        saving={state.saving}
        publishing={state.publishing}
        published={state.isPublishedView}
        canPublish={progress.canPublish}
        publishPermissionMessage={!auth.canPublish ? t('hospitality.schedulePublishManagerOnly') : undefined}
        windowErrors={progress.windowErrors}
        labels={{
          summary: t('hospitality.completeMeetingSummary', { complete: progress.completeMeetings, total: progress.totalMeetings }),
          missing: t('hospitality.publishMissingReason', { count: progress.missingAssignments }),
          save: t('hospitality.scheduleSave'),
          saving: t('hospitality.scheduleSaving'),
          publish: t('hospitality.schedulePublish'),
          publishing: t('hospitality.schedulePublishing'),
        }}
        onSave={actions.save}
        onPublish={actions.publish}
      />

      <UserPickerModal
        visible={picker.visible}
        title={picker.roleKey ? roleLabel(picker.roleKey) : t('hospitality.selectUser')}
        subtitle={picker.row ? helpers.compactDate(picker.row.meetingDate) : undefined}
        note={picker.row && picker.roleKey ? helpers.choiceDetail(picker.row, picker.roleKey) : undefined}
        users={picker.row ? filterEligibleUsers(builder.users, picker.roleKey, picker.row.meetingType) : []}
        selectedUserId={picker.selectedUserId}
        disabledReasons={picker.disabledReasons}
        allowClear={!state.isPublishedView}
        clearLabel={t('hospitality.scheduleUnassigned')}
        searchPlaceholder={t('hospitality.searchUser')}
        closeLabel={t('common.close')}
        availableLabel={t('hospitality.userAvailable')}
        selectedLabel={t('hospitality.userSelected')}
        emptyLabel={t('hospitality.noEligibleUsers')}
        noSearchResultsLabel={t('hospitality.noAvailableSearchResults')}
        onClose={picker.close}
        onSelect={picker.select}
      />
    </ScreenContainer>
  );
}

function PageHeaderText({ value, color }: { value: string; color: string }) {
  return <ThemedText style={{ color, fontSize: 12, fontWeight: '900' }}>{value}</ThemedText>;
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  scrollContent: { padding: 16, paddingBottom: 24 },
  content: { gap: 14 },
  cards: { gap: 14 },
  weekBlock: { gap: 8 },
  weekSeparator: { paddingHorizontal: 4, paddingTop: 4, borderBottomWidth: 1, borderBottomColor: `${colors.primary}44`, paddingBottom: 6 },
  eligibilityBanner: { borderWidth: 1, borderColor: `${colors.warning}66`, borderRadius: 12, backgroundColor: `${colors.warning}10`, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  eligibilityCopy: { flex: 1, minWidth: 220, gap: 2 },
  eligibilityTitle: { color: colors.textPrimary, fontSize: 13, fontWeight: '800' },
  eligibilityText: { color: colors.textSecondary, fontSize: 11 },
  vacancyPanel: { gap: 10 },
  eligibilityButton: { minHeight: 36, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.warning, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  eligibilityButtonText: { color: colors.warning, fontSize: 11, fontWeight: '800' },
});
