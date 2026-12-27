import type { ExpoPushMessage } from 'expo-server-sdk';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '../../config/firebaseAdmin.js';

/**
 * Entrega común para todo push: canal Android creado por la app y prioridad alta.
 * Sin `priority: 'high'` Expo usa prioridad normal en Android (FCM), que el modo
 * Doze retrasa hasta la siguiente ventana de mantenimiento.
 */
export const PUSH_DELIVERY_OPTIONS = {
  sound: 'default',
  channelId: 'default',
  priority: 'high',
} as const;

export const pushPreview = (locale: unknown) => ({
  title: 'OMP',
  body: locale === 'en' ? 'You have a new notification.' : locale === 'es'
    ? 'Tienes una notificación nueva.'
    : 'Nueva notificación · New notification',
});

const DEFAULT_PUSH_URL = '/(protected)/notifications';

const textOr = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

/** Único formato de push, en el primer envío y en los reintentos: nunca lleva el contenido del aviso. */
export const buildPushMessage = (params: {
  token: string;
  locale: unknown;
  notification: Record<string, unknown>;
  congregationId: string;
  notificationId: string;
}): ExpoPushMessage => ({
  to: params.token,
  ...pushPreview(params.locale),
  ...PUSH_DELIVERY_OPTIONS,
  data: {
    url: textOr((params.notification.data as { url?: unknown } | null | undefined)?.url, DEFAULT_PUSH_URL),
    type: textOr(params.notification.type, 'notification'),
    congregationId: params.congregationId,
    notificationId: params.notificationId,
  },
});

export const invalidateMatchingPushToken = async (
  userId: string, tokenDocId: string, version: unknown,
): Promise<void> => {
  if (!(version instanceof Timestamp)) return;
  const ref = adminDb.collection('users').doc(userId).collection('pushTokens').doc(tokenDocId);
  await adminDb.runTransaction(async (transaction) => {
    const current = await transaction.get(ref);
    if (!current.updateTime?.isEqual(version)) return;
    transaction.update(ref, {
      isActive: false,
      invalidatedAt: FieldValue.serverTimestamp(),
      lastError: 'DeviceNotRegistered',
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
};
