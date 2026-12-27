import { logger } from 'firebase-functions/v2';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { adminDb } from './config/firebaseAdmin.js';
import {
  EVENTS_COLLECTION, EVENT_TYPE_LABELS, createNotificationDocs, formatDate, getEventNotificationTargets, isEventType,
  type EventType,
} from './events.js';
import { buildNotificationUrl } from './modules/notifications/notification-routes.js';
import { zonedDayRange } from './planning-schedules/date-utils.js';
import { EVENT_TIME_ZONE, eventDay, isEventId } from './shared/event-planning.js';
import { logOperationalMetric } from './shared/observability.js';
import { addDaysToDateKey } from './shared/planning-meetings.js';
import { isCongregationBlocked } from './users/authorization.js';

const DAYS_BEFORE = 2;

const asText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const buildEventReminderMessage = (
  type: EventType,
  event: Record<string, unknown>
): { title: string; body: string } => {
  const start = formatDate(event.startDate);
  const end = formatDate(event.endDate);
  const location = asText(event.location);
  const when = !end || end === start ? `Es el ${start}.` : `Es del ${start} al ${end}.`;
  return {
    title: `Recordatorio: ${asText(event.title) || EVENT_TYPE_LABELS[type]}`,
    body: location ? `${when} Lugar: ${location}` : when,
  };
};

/** Avisa de los eventos que empiezan en dos días. Un anuncio no es un evento al que asistir y se omite. */
export const sendEventReminders = async (now: Date): Promise<void> => {
  const startedAt = Date.now();
  let processed = 0;
  let failed = 0;
  const day = addDaysToDateKey(eventDay(now), DAYS_BEFORE);
  const { start, end } = zonedDayRange(day, EVENT_TIME_ZONE);
  const events = await adminDb.collection(EVENTS_COLLECTION)
    .where('startDate', '>=', start).where('startDate', '<=', end).get();

  for (const doc of events.docs) {
    const event = doc.data();
    const { congregationId, type } = event;
    if (!isEventId(congregationId) || !isEventType(type) || type === 'anuncio') continue;
    try {
      if (await isCongregationBlocked(congregationId)) continue;
      const userIds = await getEventNotificationTargets(congregationId, event);
      await createNotificationDocs({
        // Con la fecha en el ID, un evento que cambia de día vuelve a recordarse.
        notificationKey: `event_reminder_${doc.id}_${day}`,
        eventId: doc.id,
        congregationId,
        userIds,
        ...buildEventReminderMessage(type, event),
        url: buildNotificationUrl({ type: 'event', category: null, eventId: doc.id }),
        eventType: type,
        version: doc.updateTime,
        actorId: null,
      });
      processed += userIds.length;
    } catch (error) {
      failed += 1;
      logger.error('Error enviando recordatorio de evento', { congregationId, eventId: doc.id, error });
    }
  }
  logOperationalMetric('notifications.event_reminders', { durationMs: Date.now() - startedAt, processed, failed });
};

export const sendEventReminderTwoDaysBefore = onSchedule(
  {
    schedule: '0 20 * * *',
    timeZone: EVENT_TIME_ZONE,
    region: 'us-central1',
    timeoutSeconds: 300,
    memory: '256MiB',
  },
  () => sendEventReminders(new Date())
);
