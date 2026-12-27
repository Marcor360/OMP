import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { adminDb } from './config/firebaseAdmin.js';
import {
  createInternalNotification,
  getUserNotificationSettings,
} from './modules/notifications/notification.firestore.js';
import { EVENT_TIME_ZONE, eventDay } from './shared/event-planning.js';
import { wantsNotification } from './shared/notification-preferences.js';
import { logOperationalMetric } from './shared/observability.js';
import { addDaysToDateKey } from './shared/planning-meetings.js';
import { isCongregationBlocked } from './users/authorization.js';
import {
  MeetingAssignmentTarget,
  collectRegisteredInternalAssignmentTargets,
  getPendingReminderTargets,
  getUnnotifiedPublishTargets,
  getWithdrawnTargets,
  markPublishNotificationSentAt,
  markReminderSentAt,
  normalizeMeetingSectionsFromDoc,
  resolveMeetingDate,
  resolveMeetingType,
  toDateLabel,
  toFirestoreSectionsPayload,
} from './modules/meetings/meeting-sections.js';

type MeetingReminderKind = 'reminder' | 'today';
type MeetingNoticeKind = 'publish' | 'update' | 'withdrawn' | MeetingReminderKind;
type PublicationStatus = 'draft' | 'awaiting_assignments' | 'published';

const NOTIFICATION_REGION = 'us-central1';
const NOTIFICATION_TIME_ZONE = EVENT_TIME_ZONE;
const REMINDER_CONCURRENCY = 5;
const REMINDER_DAYS_BEFORE: Record<MeetingReminderKind, number> = { reminder: 3, today: 0 };

const mapWithConcurrency = async <T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> => {
  for (let i = 0; i < items.length; i += limit) {
    await Promise.all(items.slice(i, i + limit).map(worker));
  }
};

const normalizeText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const sanitizeIdChunk = (value: string): string =>
  value.replace(/[^a-zA-Z0-9_-]/g, '_');

const resolvePublicationStatus = (
  value: unknown
): PublicationStatus => {
  if (value === 'awaiting_assignments' || value === 'published') return value;
  return 'draft';
};

const resolveMeetingContextFromPath = (
  path: string
): { congregationId: string; meetingId: string } | null => {
  const match = path.match(/^congregations\/([^/]+)\/meetings\/([^/]+)$/);
  if (!match) return null;

  return {
    congregationId: match[1],
    meetingId: match[2],
  };
};

const resolveMeetingDateLabel = (data: Record<string, unknown>): string => {
  const meetingDate = resolveMeetingDate(data);
  if (!meetingDate) return 'sin fecha';
  return toDateLabel(meetingDate);
};

const buildNotificationId = (params: {
  kind: MeetingNoticeKind;
  meetingId: string;
  assignmentKey: string;
  userId: string;
  eventId?: string;
}): string =>
  ['meeting', params.kind, ...[params.meetingId, params.assignmentKey, params.userId, params.eventId]
    .filter((chunk) => chunk !== undefined).map(sanitizeIdChunk)].join('_');

const buildNotificationMessage = (params: {
  kind: MeetingNoticeKind;
  meetingType: 'midweek' | 'weekend';
  assignmentTitle: string;
  meetingDateLabel: string;
}): { title: string; body: string } => {
  const meetingLabel =
    params.meetingType === 'midweek'
      ? 'reunión Vida y Ministerio Cristianos'
      : 'reunión del fin de semana';

  if (params.kind === 'publish' || params.kind === 'update') {
    return {
      title: 'Tienes una nueva asignación',
      body: `${params.assignmentTitle} en la ${meetingLabel} del ${params.meetingDateLabel}.`,
    };
  }

  if (params.kind === 'withdrawn') {
    return {
      title: 'Ya no tienes una asignación',
      body: `Se retiró tu asignación: ${params.assignmentTitle} en la ${meetingLabel} del ${params.meetingDateLabel}.`,
    };
  }

  return {
    title: params.kind === 'today' ? 'Hoy tienes una asignación' : 'Recordatorio de asignación',
    body: `Recordatorio: ${params.assignmentTitle} en la ${meetingLabel} del ${params.meetingDateLabel}.`,
  };
};

const notifyMeetingTarget = async (params: {
  notificationKind: MeetingNoticeKind;
  congregationId: string;
  meetingId: string;
  meetingType: 'midweek' | 'weekend';
  meetingDateLabel: string;
  target: MeetingAssignmentTarget;
  sentBy: string | null;
  /** Distingue avisos que pueden repetirse; es estable entre reintentos del mismo cambio. */
  eventId?: string;
}): Promise<boolean> => {
  const settings = await getUserNotificationSettings(params.target.userId);

  if (!settings || !settings.isActive) {
    return false;
  }

  if (
    settings.congregationId &&
    settings.congregationId !== params.congregationId
  ) {
    return false;
  }

  if (!wantsNotification(settings, 'platform')) {
    return false;
  }

  const message = buildNotificationMessage({
    kind: params.notificationKind,
    meetingType: params.meetingType,
    assignmentTitle: params.target.assignmentTitle,
    meetingDateLabel: params.meetingDateLabel,
  });

  const assignmentId = `${params.meetingId}:${params.target.assignmentKey}`;

  await createInternalNotification({
    notificationId: buildNotificationId({
      kind: params.notificationKind,
      meetingId: params.meetingId,
      assignmentKey: params.target.assignmentKey,
      userId: params.target.userId,
      eventId: params.eventId,
    }),
    userId: params.target.userId,
    congregationId: params.congregationId,
    category: 'platform',
    title: message.title,
    body: message.body,
    assignmentId,
    sentBy: params.sentBy,
    metadata: {
      date: params.meetingDateLabel,
      meetingId: params.meetingId,
      meetingType: params.meetingType,
      role: params.target.assignmentTitle,
    },
  });

  return true;
};

/**
 * Marca lo enviado sobre la reunion actual, no sobre la copia leida al empezar: mientras se enviaban
 * los avisos alguien pudo sustituir a una persona.
 */
const saveDeliveryMarkers = async (
  { congregationId, meetingId }: { congregationId: string; meetingId: string },
  deliveredTargetKeys: Set<string>,
  mark: typeof markPublishNotificationSentAt
): Promise<void> => {
  const ref = adminDb.collection('congregations').doc(congregationId).collection('meetings').doc(meetingId);
  await adminDb.runTransaction(async (transaction) => {
    const meeting = await transaction.get(ref);
    if (!meeting.exists) return;
    const sections = normalizeMeetingSectionsFromDoc(meeting.data() as Record<string, unknown>);
    const isStillAssigned = collectRegisteredInternalAssignmentTargets(sections)
      .some(({ targetKey }) => deliveredTargetKeys.has(targetKey));
    if (!isStillAssigned) return;
    transaction.update(ref, {
      sections: toFirestoreSectionsPayload(mark(sections, deliveredTargetKeys, Timestamp.now())),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
};

/** Editar una reunión publicada la devuelve a preparación, por eso no depende del estado. */
const processWithdrawnAssignments = async (params: {
  congregationId: string;
  meetingId: string;
  beforeData: Record<string, unknown>;
  afterData: Record<string, unknown>;
  eventId: string;
}): Promise<void> => {
  const { congregationId, meetingId, beforeData, afterData, eventId } = params;
  const targets = getWithdrawnTargets(
    normalizeMeetingSectionsFromDoc(beforeData),
    normalizeMeetingSectionsFromDoc(afterData)
  );

  await Promise.all(targets.map(async (target) => {
    try {
      await notifyMeetingTarget({
        notificationKind: 'withdrawn', congregationId, meetingId, target, eventId,
        meetingType: resolveMeetingType(afterData),
        meetingDateLabel: resolveMeetingDateLabel(afterData),
        sentBy: normalizeText(afterData.updatedBy) ?? null,
      });
    } catch (error) {
      logger.error('Error avisando de una asignacion retirada', { meetingId, assignmentKey: target.assignmentKey, error });
    }
  }));
};

const processPublishedMeetingNotifications = async (params: {
  congregationId: string;
  meetingId: string;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown>;
}): Promise<void> => {
  const afterStatus = resolvePublicationStatus(params.afterData.publicationStatus);

  if (afterStatus !== 'published') {
    return;
  }

  const beforeStatus = resolvePublicationStatus(params.beforeData?.publicationStatus);

  const sections = normalizeMeetingSectionsFromDoc(params.afterData);
  const pendingTargets = getUnnotifiedPublishTargets(sections);

  if (pendingTargets.length === 0) {
    return;
  }

  const meetingType = resolveMeetingType(params.afterData);
  const meetingDateLabel = resolveMeetingDateLabel(params.afterData);
  const sentBy = normalizeText(params.afterData.updatedBy) ?? normalizeText(params.afterData.createdBy) ?? null;

  const notificationKind =
    beforeStatus === 'published' || params.beforeData?.publishedAt
      ? 'update'
      : 'publish';

  const deliveredTargetKeys = new Set<string>();

  await Promise.all(
    pendingTargets.map(async (target) => {
      try {
        const delivered = await notifyMeetingTarget({
          notificationKind,
          congregationId: params.congregationId,
          meetingId: params.meetingId,
          meetingType,
          meetingDateLabel,
          target,
          sentBy,
        });

        if (delivered) {
          deliveredTargetKeys.add(target.targetKey);
        }
      } catch (error) {
        logger.error('Error enviando notificacion de reunion', {
          meetingId: params.meetingId,
          userId: target.userId,
          assignmentKey: target.assignmentKey,
          error,
        });
      }
    })
  );

  if (deliveredTargetKeys.size === 0) {
    return;
  }

  await saveDeliveryMarkers(params, deliveredTargetKeys, markPublishNotificationSentAt);

  logger.info('Notificaciones de reunion procesadas', {
    meetingId: params.meetingId,
    congregationId: params.congregationId,
    delivered: deliveredTargetKeys.size,
    notificationKind,
  });
};

/** El mismo día solo se recuerda la reunión de entre semana, y nunca en sábado o domingo. */
export const hasSameDayReminder = (meeting: Record<string, unknown>, day: string): boolean => {
  const weekday = new Date(`${day}T00:00:00.000Z`).getUTCDay();
  return resolveMeetingType(meeting) === 'midweek' && weekday !== 0 && weekday !== 6;
};

const processReminderForMeeting = async (params: {
  kind: MeetingReminderKind;
  day: string;
  congregationId: string;
  meetingId: string;
  meetingData: Record<string, unknown>;
}): Promise<void> => {
  const publicationStatus = resolvePublicationStatus(
    params.meetingData.publicationStatus
  );

  if (publicationStatus !== 'published' || params.meetingData.status === 'cancelled') {
    return;
  }

  const isToday = params.kind === 'today';
  const sections = normalizeMeetingSectionsFromDoc(params.meetingData);
  const pendingTargets = isToday
    ? collectRegisteredInternalAssignmentTargets(sections)
    : getPendingReminderTargets(sections);

  if (pendingTargets.length === 0) {
    return;
  }

  const meetingType = resolveMeetingType(params.meetingData);
  const meetingDateLabel = resolveMeetingDateLabel(params.meetingData);
  const sentBy = normalizeText(params.meetingData.updatedBy) ?? normalizeText(params.meetingData.createdBy) ?? null;

  const deliveredTargetKeys = new Set<string>();

  await Promise.all(
    pendingTargets.map(async (target) => {
      try {
        const delivered = await notifyMeetingTarget({
          notificationKind: params.kind,
          eventId: isToday ? params.day : undefined,
          congregationId: params.congregationId,
          meetingId: params.meetingId,
          meetingType,
          meetingDateLabel,
          target,
          sentBy,
        });

        if (delivered) {
          deliveredTargetKeys.add(target.targetKey);
        }
      } catch (error) {
        logger.error('Error enviando recordatorio de reunion', {
          meetingId: params.meetingId,
          userId: target.userId,
          assignmentKey: target.assignmentKey,
          error,
        });
      }
    })
  );

  if (deliveredTargetKeys.size === 0) {
    return;
  }

  if (!isToday) await saveDeliveryMarkers(params, deliveredTargetKeys, markReminderSentAt);

  logger.info('Recordatorios de reunion procesados', {
    kind: params.kind,
    meetingId: params.meetingId,
    congregationId: params.congregationId,
    delivered: deliveredTargetKeys.size,
  });
};

export const notifyMeetingPublicationAndChanges = onDocumentWritten(
  {
    region: NOTIFICATION_REGION,
    timeoutSeconds: 120,
    memory: '512MiB',
    maxInstances: 20,
    document: 'congregations/{congregationId}/meetings/{meetingId}',
  },
  async (event) => {
    const meetingId = event.params.meetingId;
    const congregationId = event.params.congregationId;

    if (!meetingId || !congregationId || !event.data?.after.exists) {
      return;
    }

    const beforeData = event.data.before.exists
      ? (event.data.before.data() as Record<string, unknown>)
      : null;
    const afterData = event.data.after.data() as Record<string, unknown>;

    if (beforeData) {
      await processWithdrawnAssignments({ congregationId, meetingId, beforeData, afterData, eventId: event.id });
    }

    await processPublishedMeetingNotifications({
      congregationId,
      meetingId,
      beforeData,
      afterData,
    });
  }
);

/** La reunión se guarda a medianoche de su zona: en México ese instante cae en su mismo día UTC. */
const meetingsOnDay = (day: string) => adminDb
  .collectionGroup('meetings')
  .where('meetingDate', '>=', Timestamp.fromDate(new Date(`${day}T00:00:00.000Z`)))
  .where('meetingDate', '<', Timestamp.fromDate(new Date(`${addDaysToDateKey(day, 1)}T00:00:00.000Z`)))
  .get();

export const sendMeetingReminders = async (kind: MeetingReminderKind, now: Date): Promise<void> => {
  const startedAt = Date.now();
  let processed = 0;
  let failed = 0;
  const access = new Map<string, Promise<boolean>>();
  const day = addDaysToDateKey(eventDay(now), REMINDER_DAYS_BEFORE[kind]);
  const meetings = (await meetingsOnDay(day)).docs
    .filter((meeting) => kind === 'reminder' || hasSameDayReminder(meeting.data(), day));

  logger.info('Iniciando recordatorios de reuniones', { kind, totalMeetings: meetings.length, targetDay: day });

  await mapWithConcurrency(meetings, REMINDER_CONCURRENCY, async (meetingDoc) => {
    const context = resolveMeetingContextFromPath(meetingDoc.ref.path);
    if (!context) return;

    try {
      const { congregationId } = context;
      if (!access.has(congregationId)) access.set(congregationId, isCongregationBlocked(congregationId));
      if (await access.get(congregationId)) return;
      await processReminderForMeeting({ ...context, kind, day, meetingData: meetingDoc.data() });
      processed += 1;
    } catch (error) {
      failed += 1;
      logger.error('Error procesando recordatorio de reunion', { ...context, kind, error });
    }
  });
  logOperationalMetric('notifications.meeting_reminders', { durationMs: Date.now() - startedAt, processed, failed });
};

const REMINDER_OPTIONS = {
  timeZone: NOTIFICATION_TIME_ZONE,
  region: NOTIFICATION_REGION,
  timeoutSeconds: 540,
  memory: '1GiB',
} as const;

export const sendMeetingReminderThreeDaysBefore = onSchedule(
  { ...REMINDER_OPTIONS, schedule: '0 20 * * *' },
  () => sendMeetingReminders('reminder', new Date())
);

export const sendMeetingReminderSameDay = onSchedule(
  { ...REMINDER_OPTIONS, schedule: '0 13 * * *' },
  () => sendMeetingReminders('today', new Date())
);
