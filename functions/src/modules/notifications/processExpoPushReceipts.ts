import { invalidateMatchingPushToken } from './push-token-version.js';
import type { ExpoPushReceipt } from 'expo-server-sdk';
import { FieldValue, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { adminDb } from '../../config/firebaseAdmin.js';
import { logOperationalMetric } from '../../shared/observability.js';
import { expoPushSecrets, getExpoClient } from './expo-push-client.js';
import { MAX_DURABLE_PUSH_ATTEMPTS, durableBackoffMs, expoErrorCode, isPermanentExpoResult } from './push-dispatch.helpers.js';

const PAGE_SIZE = 200;

const isDeviceNotRegistered = (receipt: ExpoPushReceipt): boolean =>
  receipt.status === 'error' && receipt.details?.error === 'DeviceNotRegistered';

/** Un recibo con fallo temporal reenvía el aviso, con la misma espera y el mismo tope que un envío fallido. */
const requeueDispatch = (dispatchRef: DocumentReference, errorClass: string): Promise<void> =>
  adminDb.runTransaction(async (transaction) => {
    const dispatch = await transaction.get(dispatchRef);
    if (dispatch.get('status') !== 'sent') return;
    const attempts = Number(dispatch.get('attempts')) || 1;
    transaction.update(dispatchRef, {
      status: attempts >= MAX_DURABLE_PUSH_ATTEMPTS ? 'exhausted' : 'pending',
      nextAttemptAt: Timestamp.fromMillis(Date.now() + durableBackoffMs(attempts)),
      lastErrorClass: errorClass,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

/** Revisa tickets que Expo aún no había convertido a receipt durante el trigger inicial. */
export const processPendingExpoPushReceipts = onSchedule(
  { schedule: 'every 5 minutes', region: 'us-central1', timeoutSeconds: 120, maxInstances: 1, secrets: expoPushSecrets() },
  async () => {
    const startedAt = Date.now();
    const pending = await adminDb.collectionGroup('pushReceipts')
      .where('status', '==', 'pending')
      .where('nextCheckAt', '<=', Timestamp.now())
      .orderBy('nextCheckAt')
      .limit(PAGE_SIZE).get();
    if (pending.empty) {
      logOperationalMetric('notifications.push_receipts_worker', {
        processed: 0,
        durationMs: Date.now() - startedAt,
      });
      return;
    }
    const receipts = await getExpoClient().getPushNotificationReceiptsAsync(pending.docs.map((doc) => doc.id));
    await Promise.all(pending.docs.map(async (doc) => {
      const receipt = receipts[doc.id];
      const data = doc.data();
      if (!receipt) {
        const attempts = typeof data.attempts === 'number' ? data.attempts + 1 : 1;
        await doc.ref.set({ attempts, status: attempts >= 12 ? 'unresolved' : 'pending', nextCheckAt: Timestamp.fromMillis(Date.now() + durableBackoffMs(attempts)), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        return;
      }
      if (isDeviceNotRegistered(receipt) && typeof data.userId === 'string' && typeof data.tokenDocId === 'string') {
        await invalidateMatchingPushToken(data.userId, data.tokenDocId, data.tokenVersion);
      }
      const code = expoErrorCode(receipt);
      const dispatchId = typeof data.dispatchId === 'string' ? data.dispatchId : null;
      const notificationRef = doc.ref.parent.parent;
      if (receipt.status === 'error' && !isPermanentExpoResult(receipt) && dispatchId && notificationRef) {
        await requeueDispatch(notificationRef.collection('pushDispatches').doc(dispatchId), code ?? 'receipt_transient');
      }
      await doc.ref.set({ status: receipt.status === 'ok' ? 'accepted' : 'error', receiptError: code, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }));
    const durationMs = Date.now() - startedAt;
    logger.info('Expo pending push receipts processed', { pending: pending.size, durationMs });
    logOperationalMetric('notifications.push_receipts_worker', { processed: pending.size, durationMs });
  }
);
