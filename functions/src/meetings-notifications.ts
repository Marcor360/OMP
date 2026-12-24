import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { adminDb } from './config/firebaseAdmin.js';
import {
  createInternalNotification,
  getUserNotificationSettings,
} from './modules/notifications/notification.firestore.js';
import { logOperationalMetric } from './shared/observability.js';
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

type MeetingNoticeKind = 'publish' | 'update' | 'reminder' | 'withdrawn';
type PublicationStatus = 'draft' | 'awaiting_assignments' | 'published';

const NOTIFICATION_REGION = 'us-central1';
const NOTIFICATION_TIME_ZONE = 'America/Mexico_City';
const REMINDER_CONCURRENCY = 5;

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

const isPlatformNotificationEnabled = (settings: {
  notificationsEnabled: boolean;
  platformNotifications: boolean;
}): boolean => settings.notificationsEnabled && settings.platformNotifications;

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
    title: 'Recordatorio de asignación',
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

  if (!isPlatformNotificationEnabled(settings)) {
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

const processReminderForMeeting = async (params: {
  congregationId: string;
  meetingId: string;
  meetingData: Record<string, unknown>;
}): Promise<void> => {
  const publicationStatus = resolvePublicationStatus(
    params.meetingData.publicationStatus
  );

  if (publicationStatus !== 'published') {
    return;
  }

  const sections = normalizeMeetingSectionsFromDoc(params.meetingData);
  const pendingTargets = getPendingReminderTargets(sections);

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
          notificationKind: 'reminder',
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

  await saveDeliveryMarkers(params, deliveredTargetKeys, markReminderSentAt);

  logger.info('Recordatorios de reunion procesados', {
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

const startOfDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);

const endOfDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

const datePlusDays = (base: Date, days: number): Date => {
  const next = new Date(base);
  next.setDate(base.getDate() + days);
  return next;
};

export const sendMeetingReminderThreeDaysBefore = onSchedule(
  {
    schedule: '0 8 * * *',
    timeZone: NOTIFICATION_TIME_ZONE,
    region: NOTIFICATION_REGION,
    timeoutSeconds: 540,
    memory: '1GiB',
  },
  async () => {
    const startedAt = Date.now();
    let processed = 0;
    let failed = 0;
    const access = new Map<string, Promise<boolean>>();
    const targetDate = datePlusDays(new Date(), 3);
    const targetStart = Timestamp.fromDate(startOfDay(targetDate));
    const targetEnd = Timestamp.fromDate(endOfDay(targetDate));

    const meetingsSnap = await adminDb
      .collectionGroup('meetings')
      .where('meetingDate', '>=', targetStart)
      .where('meetingDate', '<=', targetEnd)
      .get();

    logger.info('Iniciando recordatorios de reuniones', {
      totalMeetings: meetingsSnap.size,
      targetDay: targetDate.toISOString().slice(0, 10),
    });

    await mapWithConcurrency(
      meetingsSnap.docs,
      REMINDER_CONCURRENCY,
      async (meetingDoc) => {
      const context = resolveMeetingContextFromPath(meetingDoc.ref.path);
      if (!context) {
        return;
      }

        try {
          const { congregationId } = context;
          if (!access.has(congregationId)) access.set(congregationId, isCongregationBlocked(congregationId));
          if (await access.get(congregationId)) return;
          await processReminderForMeeting({
            congregationId: context.congregationId,
            meetingId: context.meetingId,
            meetingData: meetingDoc.data() as Record<string, unknown>,
          });
          processed += 1;
        } catch (error) {
          failed += 1;
          logger.error('Error procesando recordatorio de reunion', {
            congregationId: context.congregationId,
            meetingId: context.meetingId,
            error,
          });
        }
      }
    );
    logOperationalMetric('notifications.meeting_reminders', { durationMs: Date.now() - startedAt, processed, failed });
  }
);
