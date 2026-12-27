import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';

import { adminDb } from '../../config/firebaseAdmin.js';
import { wantsNotification } from '../../shared/notification-preferences.js';
import { buildNotificationUrl } from './notification-routes.js';

export const hospitalityPublicationNotificationId = (scheduleId: string, uid: string) =>
  'hospitality_publication_' + createHash('sha256').update(JSON.stringify([scheduleId, uid])).digest('hex');

export function isHospitalityPublicationTransition(before: unknown, after: unknown): boolean {
  return before === 'draft' && after === 'published';
}

export async function createHospitalityPublicationNotices(congregationId: string, scheduleId: string): Promise<number> {
  const congregation = adminDb.collection('congregations').doc(congregationId);
  const schedule = congregation.collection('hospitalitySchedules').doc(scheduleId);
  const initial = await schedule.get();
  if (initial.get('status') !== 'published' || initial.get('congregationId') !== congregationId) return 0;
  const items = await schedule.collection('items').where('status', '==', 'scheduled').get();
  const recipients = [...new Set(items.docs
    .filter(item => item.get('congregationId') === congregationId && item.get('scheduleId') === scheduleId)
    .map(item => item.get('userId') as unknown)
    .filter((uid): uid is string => typeof uid === 'string' && uid.length > 0 && !uid.includes('/')))];
  let created = 0;

  // One transaction per recipient, bounded concurrency; no new direct push path.
  for (let offset = 0; offset < recipients.length; offset += 8) {
    const results = await Promise.all(recipients.slice(offset, offset + 8).map(uid => adminDb.runTransaction(async tx => {
      const notificationId = hospitalityPublicationNotificationId(scheduleId, uid);
      const notice = congregation.collection('notifications').doc(notificationId);
      const [current, user, existing, assignments] = await Promise.all([
        tx.get(schedule),
        tx.get(adminDb.collection('users').doc(uid)),
        tx.get(notice),
        tx.get(schedule.collection('items').where('userId', '==', uid)),
      ]);
      if (existing.exists || current.get('status') !== 'published' || current.get('congregationId') !== congregationId) return false;
      const profile = user.data();
      const active = profile?.isActive === true || (profile?.isActive === undefined && profile?.status === 'active');
      if (!profile || !active || profile.congregationId !== congregationId
        || !wantsNotification(profile, 'hospitality')) return false;
      if (!assignments.docs.some(item => item.get('status') === 'scheduled'
        && item.get('congregationId') === congregationId && item.get('scheduleId') === scheduleId)) return false;
      const assignmentId = 'hospitality-schedule/' + scheduleId;
      tx.create(notice, {
        notificationId, userId: uid, userIds: [uid], congregationId,
        type: 'assignment', category: 'hospitality', assignmentId,
        title: 'Lista de asignaciones publicada',
        body: 'Consulta tus asignaciones de la lista aprobada en OMP.',
        isRead: false, createdAt: FieldValue.serverTimestamp(),
        sentBy: typeof current.get('updatedBy') === 'string' ? current.get('updatedBy') : null,
        data: { url: buildNotificationUrl({ type: 'assignment', category: 'hospitality', assignmentId }) },
      });
      return true;
    })));
    created += results.filter(Boolean).length;
  }
  return created;
}

// Only the explicit publish transition generates list notices; drafting, syncing,
// and subsequent edits do not send them. Firestore event retries are idempotent.
export const notifyHospitalitySchedulePublished = onDocumentUpdated({
  region: 'us-central1',
  document: 'congregations/{congregationId}/hospitalitySchedules/{scheduleId}',
  retry: true,
  timeoutSeconds: 120,
  memory: '512MiB',
  maxInstances: 3,
}, async event => {
  if (!event.data || !isHospitalityPublicationTransition(event.data.before.get('status'), event.data.after.get('status'))) return;
  await createHospitalityPublicationNotices(event.params.congregationId, event.params.scheduleId);
});
