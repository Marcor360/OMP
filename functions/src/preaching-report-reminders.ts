import { FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { adminDb } from './config/firebaseAdmin.js';
import { getRequesterProfile } from './planning-schedules/permissions.js';
import { isLastDayOfReportMonth, remindableReportMonths, shiftReportMonth } from './preaching-report-months.js';
import { EVENT_TIME_ZONE, eventDay } from './shared/event-planning.js';
import { wantsNotification } from './shared/notification-preferences.js';
import { logOperationalMetric } from './shared/observability.js';
import { isPreachingManager } from './shared/preaching-manager.js';
import { assertAdministrativeBillingAccess, isCongregationBlocked } from './users/authorization.js';

const REGION = 'us-central1';
const ALREADY_EXISTS = 6;
const MONTH_NAME = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export interface ReportReminderResult {
  /** Personas activas sin informe de ese mes. */
  missing: number;
  /** De ellas, a quiénes se avisó ahora. */
  reminded: number;
}

const submissionsRef = (congregationId: string, monthId: string) =>
  adminDb.collection(`congregations/${congregationId}/preachingReports/${monthId}/submissions`);

/** El id lleva el día: nadie recibe dos veces el mismo recordatorio, lo pida el encargado o el horario. */
const createReminder = async (params: {
  congregationId: string; monthId: string; userId: string; now: Date; sentBy: string | null;
}): Promise<boolean> => {
  const { congregationId, monthId, userId, now, sentBy } = params;
  const notificationId = `preaching_report_${monthId}_${eventDay(now)}_${userId}`;
  try {
    await adminDb.doc(`congregations/${congregationId}/notifications/${notificationId}`).create({
      userId,
      userIds: [userId],
      congregationId,
      title: 'Falta tu informe de predicación',
      body: `Aún no recibimos tu informe de ${MONTH_NAME.format(new Date(`${monthId}-01T00:00:00Z`))}. Abre este aviso para enviarlo.`,
      type: 'assignment',
      category: null,
      assignmentId: `preaching-report-${monthId}`,
      isRead: false,
      data: { url: `/(protected)/preaching?reportMonth=${monthId}` },
      createdAt: FieldValue.serverTimestamp(),
      sentBy,
      metadata: { role: 'preaching-report-reminder' },
    });
    return true;
  } catch (error) {
    if ((error as { code?: unknown }).code === ALREADY_EXISTS) return false;
    throw error;
  }
};

const remindMissingReports = async (params: {
  congregationId: string; monthId: string; now: Date; sentBy: string | null;
}): Promise<ReportReminderResult> => {
  const [users, submissions] = await Promise.all([
    adminDb.collection('users')
      .where('congregationId', '==', params.congregationId)
      .where('isActive', '==', true)
      .get(),
    submissionsRef(params.congregationId, params.monthId).select().get(),
  ]);
  const submitted = new Set(submissions.docs.map(({ id }) => id));
  const missing = users.docs.filter(({ id }) => !submitted.has(id));
  const created = await Promise.all(missing
    .filter((user) => wantsNotification(user.data(), 'preachingReports'))
    .map(({ id }) => createReminder({ ...params, userId: id })));
  return { missing: missing.length, reminded: created.filter(Boolean).length };
};

/** Sin informes en este mes ni en el anterior, la congregación no usa esta función y no se le avisa. */
const usesPreachingReports = async (congregationId: string, monthId: string): Promise<boolean> => {
  const months = await Promise.all([monthId, shiftReportMonth(monthId, -1)]
    .map((month) => submissionsRef(congregationId, month).limit(1).select().get()));
  return months.some(({ empty }) => !empty);
};

export const remindCongregationAutomatically = async (congregationId: string, now: Date): Promise<number> => {
  if (await isCongregationBlocked(congregationId)) return 0;
  const { current } = remindableReportMonths(now);
  if (!await usesPreachingReports(congregationId, current)) return 0;
  return (await remindMissingReports({ congregationId, monthId: current, now, sentBy: null })).reminded;
};

export const remindMissingPreachingReports = onCall(
  { region: REGION },
  async (request): Promise<ReportReminderResult> => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    const requester = await getRequesterProfile(request.auth.uid);
    if (!isPreachingManager(requester)) {
      throw new HttpsError('permission-denied', 'No tienes permisos para recordar los informes.');
    }
    await assertAdministrativeBillingAccess(requester.congregationId);

    const now = new Date();
    const { current, previous } = remindableReportMonths(now);
    const monthId = (request.data as { monthId?: unknown } | null)?.monthId;
    if (monthId !== current && monthId !== previous) {
      throw new HttpsError('invalid-argument', 'Solo se recuerda el informe del mes actual o del anterior.');
    }
    return remindMissingReports({
      congregationId: requester.congregationId, monthId, now, sentBy: request.auth.uid,
    });
  }
);

export const sendPreachingReportReminders = onSchedule(
  {
    // Cron no conoce el último día del mes: corre en los posibles y el handler decide.
    schedule: '0 20 28-31 * *',
    timeZone: EVENT_TIME_ZONE,
    region: REGION,
    timeoutSeconds: 300,
    memory: '256MiB',
  },
  async () => {
    const now = new Date();
    if (!isLastDayOfReportMonth(now)) return;
    const congregations = await adminDb.collection('congregations').select().get();
    let processed = 0;
    let failed = 0;

    for (const congregation of congregations.docs) {
      try {
        processed += await remindCongregationAutomatically(congregation.id, now);
      } catch (error) {
        failed += 1;
        logger.error('[preaching] report reminder failed', { congregationId: congregation.id, error });
      }
    }

    logOperationalMetric('notifications.preaching_report_reminders', {
      durationMs: Date.now() - now.getTime(), processed, failed,
    });
  }
);
