import './config/firebaseAdmin.js';

export {
  createUserByAdmin,
  listOrgChartUsersForCurrentCongregation,
  listUsersForCurrentCongregation,
  listUsersPageForCurrentCongregation,
  updateUserByAdmin,
  updateUserPasswordByAdmin,
  disableUserByAdmin,
  deleteUserByAdmin,
  getUserImportTemplateByAdmin,
  previewUserImportByAdmin,
  applyUserImportByAdmin,
} from './users.js';

export {
  beginPasskeyLogin,
  beginPasskeyRegistration,
  deletePasskey,
  finishPasskeyLogin,
  finishPasskeyRegistration,
  listPasskeys,
} from './users/passkeys.js';

export { deleteAuthUserOnProfileDelete } from "./users-sync.js";

export {
  reconcileDerivedPermissionsOnUserWrite,
  reconcileDerivedPermissionsScheduled,
} from './users/derived-permissions-trigger.js';

export {
  notifyAssignmentUsers,
  notifyCongregationAssignmentUsers,
  notifyMeetingAssignmentUsers,
} from './modules/notifications/notifyAssignmentUsers.js';

export {
  sendExpoPushOnNotificationCreated,
} from './modules/notifications/sendExpoPushOnNotificationCreated.js';
export { notifyHospitalitySchedulePublished } from './modules/notifications/hospitality-publication.js';
export { processPendingExpoPushReceipts } from './modules/notifications/processExpoPushReceipts.js';
export { processPendingExpoPushDispatches } from './modules/notifications/processPendingExpoPushDispatches.js';
export { bindPushInstallation, revokePushInstallation } from './modules/notifications/push-installation.js';

export { setMeetingPublicationStatus } from './meetings-publication.js';
export {
  createMeetingByManager,
  updateMeetingByManager,
  deleteMeetingByManager,
  syncMeetingCleaningAssignmentsByManager,
  retryMeetingCleaningSync,
  createMeetingAssignmentByManager,
  getMeetingAssignmentSaveStatus,
  getMeetingWorkReview,
  updateMeetingAssignmentByManager,
  deleteMeetingAssignmentByManager,
} from './meetings-management.js';
export { cleanupMeetingSubcollectionsOnDelete } from './meetings-cleanup.js';
export { deleteTalkTopicByManager, saveTalkTopicsByManager } from './talk-topics.js';
export { deleteUnavailablePeriod, saveUnavailablePeriod } from './unavailability.js';
export { getPlanningHealthByManager } from './planning-health.js';

export {
  createOutgoingTalkByManager,
  updateOutgoingTalkByManager,
  cancelOutgoingTalkByManager,
  completeOutgoingTalkByManager,
} from './outgoing-talks.js';

export {
  notifyMeetingPublicationAndChanges,
  sendMeetingReminderSameDay,
  sendMeetingReminderThreeDaysBefore,
} from './meetings-notifications.js';

export {
  createEventByManager,
  listEventPlanningPeople,
  updateEventByManager,
  deleteEventByManager,
  notifyEventChanges,
  scheduledEventsCleanup,
} from './events.js';
export { sendEventReminderTwoDaysBefore } from './event-reminders.js';

export {
  scheduledDataCleanup,
} from "./maintenance/scheduled-data-cleanup.js";

export {
  scheduledLegacyRootNotificationsMigration,
  scheduledNotificationsCleanup,
} from "./maintenance/scheduled-notifications-cleanup.js";

export {
  markDashboardStaleOnAssignmentWrite,
  markDashboardStaleOnMeetingAssignmentWrite,
  markDashboardStaleOnMeetingWrite,
  refreshDashboardSummaryForCurrentCongregation,
  scheduledDashboardSummaryRefresh,
} from "./dashboard-summary.js";

export {
  scheduledMonthlyTerritoryAssignmentsCleanup,
} from "./territories-maintenance.js";

export {
  remindNextMonthTerritoryAssignments,
} from "./territories-notifications.js";

export {
  remindMissingPreachingReports,
  sendPreachingReportReminders,
} from './preaching-report-reminders.js';

export {
  addCleaningGroupMembersByManager,
  createCleaningGroupByManager,
  deactivateCleaningGroupByManager,
  deleteCleaningGroupByManager,
  listCleaningAssignableUsersPageByManager,
  listCleaningGroupMembersPageForCurrentUser,
  listCleaningGroupsForCurrentUser,
  removeCleaningGroupMemberByManager,
  updateCleaningGroupByManager,
} from './cleaning.js';

export {
  getHospitalityPlanningAvailability,
  archiveHospitalityScheduleByManager,
  assignHospitalityAssignmentByManager,
  ensurePlanningMeetingsByManager,
  publishCleaningScheduleByManager,
  publishHospitalityScheduleByManager,
  saveHospitalityScheduleDraftByManager,
  substituteHospitalityAssignmentByManager,
} from './planning-schedules.js';

export {
  createStripeCheckoutSession,
  createStripePortalSession,
  getStripeBillingUsage,
  scheduledBillingHistoryCleanup,
  sendBillingPaymentReminders,
  stripeWebhook,
} from './billing/stripe.js';

export { setBillingExemptionByRootAdmin } from './billing/admin-exemption.js';

export {
  reconcileOrgChartOnUserWrite,
  regenerateOrgChart,
} from './organization/triggers.js';

export { saveServiceGroupByAdmin } from "./event-groups.js";
