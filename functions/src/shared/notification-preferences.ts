/**
 * Temas de aviso que cada persona puede apagar en Configuración.
 * PURO: lo comparten la app y las Functions. Un aviso nuevo necesita aquí su tema,
 * y su campo en rules_src/08-users-validation.rules.
 */
export const NOTIFICATION_TOPIC_FIELDS = {
  platform: 'platformNotifications',
  cleaning: 'cleaningNotifications',
  hospitality: 'hospitalityNotifications',
  outgoingTalks: 'outgoingTalksNotifications',
  events: 'eventsNotifications',
  territories: 'territoriesNotifications',
  billing: 'billingNotifications',
  preachingReports: 'preachingReportsNotifications',
} as const;

export type NotificationTopic = keyof typeof NOTIFICATION_TOPIC_FIELDS;
export type NotificationPreferenceField =
  | 'notificationsEnabled'
  | typeof NOTIFICATION_TOPIC_FIELDS[NotificationTopic];
export type NotificationPreferences = Record<NotificationPreferenceField, boolean>;

type StoredPreferences = Partial<Record<NotificationPreferenceField, unknown>>;

/** Sin valor guardado, el aviso está activo. */
export const readNotificationPreferences = (
  profile: StoredPreferences | null | undefined
): NotificationPreferences => ({
  notificationsEnabled: profile?.notificationsEnabled !== false,
  platformNotifications: profile?.platformNotifications !== false,
  cleaningNotifications: profile?.cleaningNotifications !== false,
  hospitalityNotifications: profile?.hospitalityNotifications !== false,
  outgoingTalksNotifications: profile?.outgoingTalksNotifications !== false,
  eventsNotifications: profile?.eventsNotifications !== false,
  territoriesNotifications: profile?.territoriesNotifications !== false,
  billingNotifications: profile?.billingNotifications !== false,
  preachingReportsNotifications: profile?.preachingReportsNotifications !== false,
});

export const wantsNotification = (
  profile: StoredPreferences | null | undefined,
  topic: NotificationTopic
): boolean =>
  profile?.notificationsEnabled !== false && profile?.[NOTIFICATION_TOPIC_FIELDS[topic]] !== false;

interface ServiceProfile {
  servicePosition?: unknown;
  serviceDepartment?: unknown;
  serviceAssignments?: unknown;
}

const isPreachingDuty = (position: unknown, department: unknown): boolean =>
  (position === 'encargado' || position === 'auxiliar') &&
  (department === 'predicacion' || department === 'territorios');

/** Encargados y auxiliares de predicación o territorios reciben el recordatorio mensual. */
export const receivesTerritoryReminders = (profile: ServiceProfile): boolean =>
  isPreachingDuty(profile.servicePosition, profile.serviceDepartment) ||
  (Array.isArray(profile.serviceAssignments) &&
    profile.serviceAssignments.some((assignment: ServiceDuty | null | undefined) =>
      isPreachingDuty(assignment?.position, assignment?.department)));

interface ServiceDuty { position?: unknown; department?: unknown }
