import {
  receivesTerritoryReminders,
  type NotificationTopic,
} from '@/functions/src/shared/notification-preferences';
import { cleaningParticipationAllowed, type ParticipationRole } from '@/functions/src/shared/participation';
import { isElderOrServant } from '@/functions/src/shared/privileges';
import type { AppTranslationKey } from '@/src/i18n/index';
import type { AppUser } from '@/src/types/user';
import { canViewBilling } from '@/src/utils/users/billing-permissions';

const LIST_ROLES: readonly ParticipationRole[] = [
  'chairman', 'microphone', 'attendant', 'audioVideo', 'watchtowerReader', 'midweekBibleStudyReader',
];

/** Sin participación configurada, el privilegio basta. Agotarla no quita los avisos de lo ya asignado. */
const canServeAs = (user: AppUser, roles: readonly ParticipationRole[]): boolean =>
  isElderOrServant(user) &&
  (!user.participation || user.participation.roles.some((role) => roles.includes(role)));

type NotificationTopicOption = {
  topic: NotificationTopic;
  labelKey: AppTranslationKey;
  descriptionKey: AppTranslationKey;
  /** Mismo criterio con el que el servidor elige a quién avisar. */
  canReceive: (user: AppUser) => boolean;
};

const TOPIC_OPTIONS: readonly NotificationTopicOption[] = [
  {
    topic: 'platform',
    labelKey: 'settings.notifications.platform',
    descriptionKey: 'settings.notifications.platform.desc',
    canReceive: () => true,
  },
  {
    topic: 'hospitality',
    labelKey: 'settings.notifications.hospitality',
    descriptionKey: 'settings.notifications.hospitality.desc',
    canReceive: (user) => canServeAs(user, LIST_ROLES),
  },
  {
    topic: 'outgoingTalks',
    labelKey: 'settings.notifications.outgoingTalks',
    descriptionKey: 'settings.notifications.outgoingTalks.desc',
    canReceive: (user) => canServeAs(user, ['speaker']),
  },
  {
    topic: 'cleaning',
    labelKey: 'settings.notifications.cleaning',
    descriptionKey: 'settings.notifications.cleaning.desc',
    canReceive: (user) => Boolean(user.cleaningGroupId) || cleaningParticipationAllowed(user),
  },
  {
    topic: 'territories',
    labelKey: 'settings.notifications.territories',
    descriptionKey: 'settings.notifications.territories.desc',
    canReceive: receivesTerritoryReminders,
  },
  {
    topic: 'preachingReports',
    labelKey: 'settings.notifications.preachingReports',
    descriptionKey: 'settings.notifications.preachingReports.desc',
    canReceive: () => true,
  },
  {
    topic: 'billing',
    labelKey: 'settings.notifications.billing',
    descriptionKey: 'settings.notifications.billing.desc',
    canReceive: canViewBilling,
  },
  {
    topic: 'events',
    labelKey: 'settings.notifications.events',
    descriptionKey: 'settings.notifications.events.desc',
    canReceive: () => true,
  },
];

export const getNotificationTopics = (user: AppUser | null): NotificationTopicOption[] =>
  user ? TOPIC_OPTIONS.filter(({ canReceive }) => canReceive(user)) : [];
