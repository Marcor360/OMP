import { createHash } from 'node:crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { adminDb } from './config/firebaseAdmin.js';
import { deleteNotificationPage } from './maintenance/delete-notification-page.js';
import { buildNotificationUrl } from './modules/notifications/notification-routes.js';
import { getRequesterProfile, type RequesterProfile } from './planning-schedules/permissions.js';
import { ANNOUNCEMENT_LIMITS, findAnnouncementIssue, normalizeAnnouncement } from './shared/announcements.js';
import { criticalCallableOptions } from './shared/callable-security.js';
import { canManageEvents } from './shared/events-access.js';
import { wantsNotification } from './shared/notification-preferences.js';
import { hasPermission } from './shared/permissions.js';
import { assertAdministrativeBillingAccess } from './users/authorization.js';

const DAY_MS = 86_400_000;
const NOTICE_PAGE_SIZE = 400;
const callableOptions = { ...criticalCallableOptions, timeoutSeconds: 120, memory: '256MiB' as const, maxInstances: 3 };

const congregationRef = (congregationId: string) => adminDb.collection('congregations').doc(congregationId);

/** Mismo permiso «avisos» que los eventos, que ya avisan a toda la congregación. */
const canSendAnnouncements = (requester: RequesterProfile): boolean =>
  canManageEvents(requester, {
    hasAvisosPermission: (action) => hasPermission({ permissions: requester.permissions }, 'avisos', action),
  });

/** La congregación sale siempre del perfil: el cliente no puede elegir otra. */
const resolveSender = async (request: CallableRequest): Promise<RequesterProfile & { uid: string }> => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
  const requester = await getRequesterProfile(request.auth.uid);
  if (!canSendAnnouncements(requester)) {
    throw new HttpsError('permission-denied', 'No tienes permisos para enviar anuncios.');
  }
  await assertAdministrativeBillingAccess(requester.congregationId);
  return { ...requester, uid: request.auth.uid };
};

const parseContent = (data: Record<string, unknown>) => {
  const content = normalizeAnnouncement(data);
  const issue = findAnnouncementIssue(content);
  if (issue === 'missing') throw new HttpsError('invalid-argument', 'Escribe el título y el mensaje del anuncio.');
  if (issue === 'tooLong') throw new HttpsError('invalid-argument', 'El anuncio es demasiado largo.');
  return content;
};

/** Personas activas de la congregación con los anuncios encendidos, menos quien envía. */
const listRecipients = async (congregationId: string, senderUid: string): Promise<string[]> => {
  const users = await adminDb.collection('users')
    .where('congregationId', '==', congregationId).where('isActive', '==', true).get();
  return users.docs
    .filter((user) => user.id !== senderUid && wantsNotification(user.data(), 'announcements'))
    .map((user) => user.id);
};

export const sendAnnouncementByManager = onCall(
  callableOptions,
  async (request): Promise<{ announcementId: string; recipientCount: number }> => {
    const sender = await resolveSender(request);
    const data = (request.data ?? {}) as Record<string, unknown>;
    const content = parseContent(data);
    if (typeof data.requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(data.requestId)) {
      throw new HttpsError('invalid-argument', 'El identificador de guardado no es válido.');
    }

    const congregation = congregationRef(sender.congregationId);
    // Aparte de los anuncios: borrar uno no devuelve su lugar en el límite diario.
    const sendLog = congregation.collection('private').doc('announcementSends');
    const announcement = congregation.collection('announcements').doc(
      createHash('sha256').update(JSON.stringify([sender.uid, data.requestId])).digest('hex')
    );
    const recipients = await listRecipients(sender.congregationId, sender.uid);
    const url = buildNotificationUrl({ type: 'announcement', category: null });

    // Anuncio y avisos se guardan juntos: reintentar no lo envía dos veces ni a medias.
    const recipientCount = await adminDb.runTransaction(async (transaction) => {
      const existing = await transaction.get(announcement);
      if (existing.exists) return existing.get('recipientCount') as number;
      const now = Date.now();
      const recentSends = ((await transaction.get(sendLog)).get('sentAt') as Timestamp[] | undefined ?? [])
        .filter((sentAt) => sentAt.toMillis() > now - DAY_MS);
      if (recentSends.length >= ANNOUNCEMENT_LIMITS.perDay) {
        throw new HttpsError('resource-exhausted', 'Se alcanzó el máximo de anuncios por día.');
      }
      transaction.set(sendLog, { sentAt: [...recentSends, Timestamp.fromMillis(now)] });

      const createdAt = FieldValue.serverTimestamp();
      transaction.create(announcement, {
        congregationId: sender.congregationId, ...content, recipientCount: recipients.length,
        createdBy: sender.uid, createdByName: sender.displayName ?? null, createdAt,
      });
      recipients.forEach((userId) => {
        const notificationId = `announcement_${announcement.id}_${userId}`;
        transaction.create(congregation.collection('notifications').doc(notificationId), {
          notificationId, userId, userIds: [userId], congregationId: sender.congregationId,
          type: 'announcement', announcementId: announcement.id,
          // Las apps anteriores a los anuncios descartan un aviso sin assignmentId.
          assignmentId: `announcement/${announcement.id}`,
          ...content, isRead: false, createdAt, sentBy: sender.uid, data: { url },
        });
      });
      return recipients.length;
    });
    return { announcementId: announcement.id, recipientCount };
  }
);

/** El anuncio se borra al final: si algo falla, sigue visible y se puede reintentar. */
export const deleteAnnouncementByManager = onCall(callableOptions, async (request): Promise<{ ok: true }> => {
  const { congregationId } = await resolveSender(request);
  const announcementId = (request.data as { announcementId?: unknown } | null)?.announcementId;
  if (typeof announcementId !== 'string' || !announcementId || announcementId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Solicitud invalida.');
  }

  const congregation = congregationRef(congregationId);
  const notices = congregation.collection('notifications')
    .where('announcementId', '==', announcementId).limit(NOTICE_PAGE_SIZE);
  for (let page = await notices.get(); !page.empty; page = await notices.get()) {
    const { deleted, errors } = await deleteNotificationPage(page.docs);
    if (errors || !deleted) throw new HttpsError('aborted', 'No se pudieron retirar todos los avisos del anuncio.');
  }
  await congregation.collection('announcements').doc(announcementId).delete();
  return { ok: true };
});
