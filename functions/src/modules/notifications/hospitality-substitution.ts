import { randomUUID } from 'node:crypto';
import { logger } from 'firebase-functions/v2';

import { createInternalNotification, getUserNotificationSettings } from './notification.firestore.js';

export type HospitalityAssignmentChange = {
  congregationId: string;
  scheduleId: string;
  roleLabel: string;
  /** Fecha de la reunión, YYYY-MM-DD. */
  meetingDate: string;
  previousUserId: string | null;
  newUserId: string;
  /** Con la reunión publicada, el aviso de la reunión ya informa a la persona nueva. */
  isMeetingPublished: boolean;
  sentBy: string;
};

const dateLabel = (dateKey: string): string =>
  new Date(`${dateKey}T00:00:00.000Z`).toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });

export const buildHospitalityChangeNotices = (
  change: HospitalityAssignmentChange
): { userId: string; title: string; body: string }[] => {
  if (change.previousUserId === change.newUserId) return [];
  const detail = `${change.roleLabel}, ${dateLabel(change.meetingDate)}`;

  return [
    ...(change.isMeetingPublished ? [] : [{
      userId: change.newUserId, title: 'Tienes una nueva asignación', body: `${detail}.`,
    }]),
    ...(change.previousUserId ? [{
      userId: change.previousUserId, title: 'Ya no tienes una asignación', body: `Otra persona se encargará: ${detail}.`,
    }] : []),
  ];
};

/** El cambio ya quedó guardado: un aviso que falla se registra, pero no lo revierte. */
export const notifyHospitalityAssignmentChange = async (change: HospitalityAssignmentChange): Promise<void> => {
  const { congregationId, scheduleId, sentBy } = change;

  await Promise.all(buildHospitalityChangeNotices(change).map(async ({ userId, title, body }) => {
    try {
      const settings = await getUserNotificationSettings(userId);
      if (!settings?.isActive || settings.congregationId !== congregationId
        || !settings.notificationsEnabled || !settings.hospitalityNotifications) return;

      await createInternalNotification({
        notificationId: `hospitality_change_${randomUUID()}`,
        userId, congregationId, title, body, sentBy,
        category: 'hospitality',
        assignmentId: `hospitality-schedule/${scheduleId}`,
        metadata: { date: change.meetingDate, role: change.roleLabel },
      });
    } catch (error) {
      logger.error('No se pudo avisar de un cambio de asignacion', { congregationId, scheduleId, error });
    }
  }));
};
