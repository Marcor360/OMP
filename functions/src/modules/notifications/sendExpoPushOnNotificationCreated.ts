import { PUSH_DELIVERY_OPTIONS, invalidateMatchingPushToken, pushPreview } from './push-token-version.js';
import { Expo, ExpoPushMessage, ExpoPushReceipt, ExpoPushTicket } from 'expo-server-sdk';
import { FieldValue, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

import { adminDb } from '../../config/firebaseAdmin.js';
import { expoPushSecrets, getExpoClient } from './expo-push-client.js';
import { classifyPushRequestFailure, durableBackoffMs, expoErrorCode, isPermanentExpoResult, isTransientTransportError, sanitizePushError } from './push-dispatch.helpers.js';

const MAX_PUSH_ATTEMPTS = 3;

const triggerOptions = {
  region: 'us-central1' as const,
  timeoutSeconds: 60,
  memory: '256MiB' as const,
  maxInstances: 3,
  secrets: expoPushSecrets(),
};

const asStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
};

const asNonEmptyString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const isDeviceNotRegisteredTicket = (ticket: ExpoPushTicket): boolean => {
  return ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered';
};

const getActivePushTokenDocs = async (
  userId: string,
  congregationId: string
) => {
  const snap = await adminDb
    .collection('users')
    .doc(userId)
    .collection('pushTokens')
    .where('isActive', '==', true)
    .where('congregationId', '==', congregationId)
    .get();

  return snap.docs;
};

const isDeviceNotRegisteredReceipt = (receipt: ExpoPushReceipt): boolean =>
  receipt.status === 'error' && receipt.details?.error === 'DeviceNotRegistered';

const sendWithRetry = async (messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> => {
  let attempt = 0;
  while (true) {
    try {
      return await getExpoClient().sendPushNotificationsAsync(messages);
    } catch (error) {
      attempt += 1;
      if (attempt >= MAX_PUSH_ATTEMPTS || !isTransientTransportError(error)) throw error;
      await new Promise<void>((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 1)));
    }
  }
};

export const sendExpoPushOnNotificationCreated = onDocumentCreated(
  {
    ...triggerOptions,
    document: 'congregations/{congregationId}/notifications/{notificationId}',
  },
  async (event) => {
    const congregationId = event.params.congregationId;
    const notificationId = event.params.notificationId;
    const snapshot = event.data;

    if (!snapshot || !congregationId || !notificationId) {
      return;
    }

    const data = snapshot.data() as Record<string, unknown>;
    const singleUserId = asNonEmptyString(data.userId);
    const userIds = Array.from(
      new Set([
        ...asStringArray(data.userIds),
        ...(singleUserId ? [singleUserId] : []),
      ])
    );
    const title = asNonEmptyString(data.title);
    const body = asNonEmptyString(data.body);
    const type = asNonEmptyString(data.type) ?? 'notification';
    const payloadData =
      data.data && typeof data.data === 'object'
        ? (data.data as Record<string, unknown>)
        : {};
    const url = asNonEmptyString(payloadData.url) ?? '/(protected)/notifications';

    if (userIds.length === 0 || !title || !body) {
      logger.info('Skipping Expo push: notification payload is incomplete', {
        congregationId,
        notificationId,
        userIds: userIds.length,
        hasTitle: Boolean(title),
        hasBody: Boolean(body),
      });
      return;
    }

    const tokenDocsByToken = new Map<
      string,
      { userId: string; tokenDocId: string; version: Timestamp; locale: unknown }
    >();
    const tokenLookupFailedUsers: string[] = [];

    await Promise.all(
      userIds.map(async (userId) => {
        try {
          const tokenDocs = await getActivePushTokenDocs(userId, congregationId);

          tokenDocs.forEach((tokenDoc) => {
            const token = asNonEmptyString(tokenDoc.data().token);

            if (!token || !Expo.isExpoPushToken(token)) {
              return;
            }

            tokenDocsByToken.set(token, {
              userId,
              tokenDocId: tokenDoc.id,
              version: tokenDoc.updateTime,
              locale: tokenDoc.get('locale'),
            });
          });

        } catch (error) {
          tokenLookupFailedUsers.push(userId);
          logger.error('Failed to read Expo push tokens for user', {
            congregationId,
            notificationId,
            userId,
            error,
          });
        }
      })
    );

    const notificationRef = snapshot.ref;
    const dispatchRefsByToken = new Map<string, DocumentReference>();
    const claimedTokens: string[] = [];
    await Promise.all(Array.from(tokenDocsByToken.entries()).map(async ([token, tokenDoc]) => {
      const dispatchRef = notificationRef.collection('pushDispatches').doc(tokenDoc.tokenDocId);
      const claimed = await adminDb.runTransaction(async (transaction) => {
        const current = await transaction.get(dispatchRef);
        if (current.exists) return false;
        const now = Timestamp.now();
        transaction.create(dispatchRef, {
          notificationId, congregationId, dispatchId: dispatchRef.id,
          userId: tokenDoc.userId, tokenDocId: tokenDoc.tokenDocId,
          status: 'processing', attempts: 1, nextAttemptAt: now,
          processingStartedAt: now, leaseUntil: Timestamp.fromMillis(now.toMillis() + 120_000),
          createdAt: now, updatedAt: now, lastErrorClass: null, lastErrorMessage: null,
        });
        return true;
      });
      if (claimed) {
        claimedTokens.push(token);
        dispatchRefsByToken.set(token, dispatchRef);
      }
    }));

    await Promise.all(tokenLookupFailedUsers.map((userId) =>
      notificationRef.collection('pushDispatches').doc(`resolve-${userId}`).set({
        notificationId, congregationId, dispatchId: `resolve-${userId}`,
        userId, tokenDocId: '', status: 'pending', attempts: 0,
        nextAttemptAt: Timestamp.fromMillis(Date.now() + 60_000),
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
        lastErrorClass: 'token_lookup', lastErrorMessage: 'Active token lookup failed',
      }, { merge: false })
    ));

    const messages: ExpoPushMessage[] = claimedTokens.map(
      (token) => ({
        to: token,
        ...pushPreview(tokenDocsByToken.get(token)?.locale),
        ...PUSH_DELIVERY_OPTIONS,
        data: {
          url,
          type,
          congregationId,
          notificationId,
        },
      })
    );

    if (messages.length === 0) {
      logger.info('Skipping Expo push: no active Expo tokens found', {
        congregationId,
        notificationId,
        userIds: userIds.length,
      });
      return;
    }

    const expo = getExpoClient();
    const chunks = expo.chunkPushNotifications(messages);

    for (const chunk of chunks) {
      try {
        const tickets = await sendWithRetry(chunk);
        const receiptToToken = new Map<string, string>();

        await Promise.all(
          tickets.map(async (ticket, index) => {
            const token = chunk[index]?.to;
            const tokenValue = Array.isArray(token) ? token[0] : token;

            if (!tokenValue || typeof tokenValue !== 'string') {
              return;
            }

            if (isDeviceNotRegisteredTicket(ticket)) {
              const tokenDoc = tokenDocsByToken.get(tokenValue);

              if (tokenDoc?.tokenDocId) {
                await invalidateMatchingPushToken(tokenDoc.userId, tokenDoc.tokenDocId, tokenDoc.version);
              }
              await dispatchRefsByToken.get(tokenValue)?.set({ status: 'permanent_error', leaseUntil: FieldValue.delete(), lastErrorClass: 'DeviceNotRegistered', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
              return;
            }

            if (ticket.status === 'error') {
              const code = expoErrorCode(ticket) ?? 'unknown';
              const dispatchRef = dispatchRefsByToken.get(tokenValue);
              if (dispatchRef) {
                await dispatchRef.set(isPermanentExpoResult(ticket) ? {
                  status: 'permanent_error', leaseUntil: FieldValue.delete(), lastErrorClass: code,
                  lastErrorMessage: sanitizePushError(ticket.message), updatedAt: FieldValue.serverTimestamp(),
                } : {
                  status: 'pending', leaseUntil: FieldValue.delete(), lastErrorClass: code,
                  lastErrorMessage: sanitizePushError(ticket.message),
                  nextAttemptAt: Timestamp.fromMillis(Date.now() + durableBackoffMs(1)), updatedAt: FieldValue.serverTimestamp(),
                }, { merge: true });
              }
              logger.error('Expo push ticket failed', {
                congregationId,
                notificationId,
                message: ticket.message,
                details: ticket.details,
              });
            }
            if (ticket.status === 'ok') {
              receiptToToken.set(ticket.id, tokenValue);
              const tokenDoc = tokenDocsByToken.get(tokenValue);
              if (tokenDoc) {
                await dispatchRefsByToken.get(tokenValue)?.set({ status: 'sent', ticketId: ticket.id, leaseUntil: FieldValue.delete(), sentAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                await snapshot.ref.collection('pushReceipts').doc(ticket.id).set({
                  userId: tokenDoc.userId,
                  tokenDocId: tokenDoc.tokenDocId,
                  tokenVersion: tokenDoc.version,
                  congregationId,
                  notificationId,
                  dispatchId: tokenDoc.tokenDocId,
                  status: 'pending',
                  attempts: 0,
                  nextCheckAt: Timestamp.fromMillis(Date.now() + 60_000),
                  createdAt: FieldValue.serverTimestamp(),
                  updatedAt: FieldValue.serverTimestamp(),
                });
              }
            }
          })
        );
        for (const receiptIds of expo.chunkPushNotificationReceiptIds(
          Array.from(receiptToToken.keys())
        )) {
          // Los tickets ya están guardados como `sent`: si esta consulta anticipada
          // falla, el worker de receipts la repite. No debe reencolar el envío.
          const receipts = await expo.getPushNotificationReceiptsAsync(receiptIds).catch((error: unknown) => {
            logger.warn('Expo push receipts deferred to worker', {
              congregationId,
              notificationId,
              error: sanitizePushError(error),
            });
            return {};
          });
          await Promise.all(Object.entries(receipts).map(async ([receiptId, receipt]) => {
            const tokenValue = receiptToToken.get(receiptId);
            const tokenDoc = tokenValue ? tokenDocsByToken.get(tokenValue) : null;
            if (isDeviceNotRegisteredReceipt(receipt) && tokenValue && tokenDoc?.tokenDocId) {
              await invalidateMatchingPushToken(tokenDoc.userId, tokenDoc.tokenDocId, tokenDoc.version);
            }
            if (receipt.status === 'error' && !isPermanentExpoResult(receipt) && tokenDoc) {
              await snapshot.ref.collection('pushDispatches').doc(tokenDoc.tokenDocId).set({
                status: 'pending', nextAttemptAt: Timestamp.fromMillis(Date.now() + durableBackoffMs(1)),
                lastErrorClass: expoErrorCode(receipt) ?? 'receipt_transient', updatedAt: FieldValue.serverTimestamp(),
              }, { merge: true });
            }
          }));
          logger.info('Expo push receipts processed', {
            congregationId,
            notificationId,
            receiptSuccessCount: Object.values(receipts).filter((receipt) => receipt.status === 'ok').length,
            receiptErrorCount: Object.values(receipts).filter((receipt) => receipt.status === 'error').length,
          });
          await Promise.all(Object.entries(receipts).map(([receiptId, receipt]) =>
            snapshot.ref.collection('pushReceipts').doc(receiptId).set({
              status: receipt.status === 'ok' ? 'accepted' : 'error',
              receiptError: receipt.status === 'error' ? receipt.details?.error ?? 'unknown' : null,
              updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true })
          ));
        }
      } catch (error) {
        const { errorClass, retryable } = classifyPushRequestFailure(error);
        await Promise.all(chunk.map(async (message) => {
          const tokenValue = Array.isArray(message.to) ? message.to[0] : message.to;
          const dispatchRef = typeof tokenValue === 'string' ? dispatchRefsByToken.get(tokenValue) : null;
          if (!dispatchRef) return;
          await dispatchRef.set(retryable ? {
            status: 'pending', leaseUntil: FieldValue.delete(), nextAttemptAt: Timestamp.fromMillis(Date.now() + durableBackoffMs(1)),
            lastErrorClass: errorClass, lastErrorMessage: sanitizePushError(error), updatedAt: FieldValue.serverTimestamp(),
          } : {
            status: 'permanent_error', leaseUntil: FieldValue.delete(), lastErrorClass: errorClass,
            lastErrorMessage: sanitizePushError(error), updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
        }));
        logger.error('Expo push chunk failed', {
          congregationId,
          notificationId,
          errorClass,
          error: sanitizePushError(error),
        });
      }
    }
  }
);
