import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { firestorePushTokenRepository } from '@/src/services/repositories/firestore/firestore-push-token-repository';
import type { PushTokenRepository } from '@/src/services/repositories/ports/push-token-repository.port';
import { PermissionStatus } from '@/src/types/permissions.types';
import {
  canUseRemotePushNotifications,
  isExpoGo,
  isPhysicalDevice,
} from '@/src/utils/runtime';

type PushRegistrationFailureReason =
  | 'EXPO_GO_UNSUPPORTED'
  | 'WEB_UNSUPPORTED'
  | 'PHYSICAL_DEVICE_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'MISSING_PROJECT_ID'
  | 'UNKNOWN_ERROR';

export type PushNotificationRegistrationResult =
  | {
      ok: true;
      token: string;
    }
  | {
      ok: false;
      reason: PushRegistrationFailureReason;
      message: string;
    };

const DEFAULT_CHANNEL_ID = 'default';
type NotificationsModule = typeof import('expo-notifications');

let notificationsModulePromise: Promise<NotificationsModule | null> | null = null;
let notificationHandlerConfigured = false;
const pushTokenRepository: PushTokenRepository = firestorePushTokenRepository;

const loadExpoNotifications = async (): Promise<NotificationsModule | null> => {
  if (!canUseRemotePushNotifications) {
    return null;
  }

  notificationsModulePromise ??= import('expo-notifications').catch(() => null);
  return notificationsModulePromise;
};

const mapExpoStatus = (
  raw: 'granted' | 'denied' | 'undetermined' | string
): PermissionStatus => {
  switch (raw) {
    case 'granted':
      return 'granted';
    case 'denied':
      return 'denied';
    case 'undetermined':
      return 'undetermined';
    default:
      return 'unavailable';
  }
};

const resolveProjectId = (): string | null => {
  const easProjectId =
    ((Constants as { easConfig?: { projectId?: unknown } }).easConfig
      ?.projectId as unknown) ?? null;
  if (typeof easProjectId === 'string' && easProjectId.trim().length > 0) {
    return easProjectId.trim();
  }

  const extraProjectId =
    (
      (Constants as { expoConfig?: { extra?: { eas?: { projectId?: unknown } } } })
        .expoConfig?.extra?.eas?.projectId as unknown
    ) ?? null;
  if (typeof extraProjectId === 'string' && extraProjectId.trim().length > 0) {
    return extraProjectId.trim();
  }

  return null;
};

const tokenToDocId = (token: string): string =>
  encodeURIComponent(token).replace(/\./g, '%2E');

type PushTokenSubscription = { remove: () => void };

/** Muestra banner, sonido y badge también con la app en primer plano. Idempotente. */
export const configureGlobalNotificationHandler = (): void => {
  if (!canUseRemotePushNotifications || notificationHandlerConfigured) {
    return;
  }
  notificationHandlerConfigured = true;

  void loadExpoNotifications().then((Notifications) => {
    Notifications?.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  });
};

/**
 * Android 13+ solo muestra el diálogo de POST_NOTIFICATIONS si ya existe un canal,
 * y FCM entrega en este canal (`channelId: 'default'` en el backend).
 */
const ensureDefaultNotificationChannel = async (): Promise<void> => {
  if (Platform.OS !== 'android' || !canUseRemotePushNotifications) {
    return;
  }

  const Notifications = await loadExpoNotifications();
  if (!Notifications) return;

  await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
    name: 'Notificaciones',
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
};

export const getPushNotificationPermissionStatus =
  async (): Promise<PermissionStatus> => {
    if (!canUseRemotePushNotifications) {
      return 'unavailable';
    }

    try {
      const Notifications = await loadExpoNotifications();
      if (!Notifications) return 'unavailable';

      const { status } = await Notifications.getPermissionsAsync();
      return mapExpoStatus(status);
    } catch {
      return 'unavailable';
    }
  };

export const requestPushNotificationPermission =
  async (): Promise<PermissionStatus> => {
    if (!canUseRemotePushNotifications) {
      return 'unavailable';
    }

    try {
      await ensureDefaultNotificationChannel();
      const Notifications = await loadExpoNotifications();
      if (!Notifications) return 'unavailable';

      const { status } = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });

      return mapExpoStatus(status);
    } catch {
      return 'denied';
    }
  };

export const registerExpoPushTokenForUser = async (params: {
  userId: string | null;
  congregationId: string | null;
}): Promise<PushNotificationRegistrationResult> => {
  const userId = params.userId?.trim() ?? '';
  const congregationId = params.congregationId?.trim() ?? '';

  if (Platform.OS === 'web') {
    return {
      ok: false,
      reason: 'WEB_UNSUPPORTED',
      message: 'Las notificaciones push remotas no estan disponibles en web.',
    };
  }

  if (isExpoGo) {
    return {
      ok: false,
      reason: 'EXPO_GO_UNSUPPORTED',
      message:
        'Las notificaciones push remotas no estan disponibles en Expo Go. Usa una development build o release build.',
    };
  }

  if (!isPhysicalDevice || !Device.isDevice) {
    return {
      ok: false,
      reason: 'PHYSICAL_DEVICE_REQUIRED',
      message: 'Las notificaciones push remotas requieren un dispositivo fisico.',
    };
  }

  if (!userId || !congregationId) {
    return {
      ok: false,
      reason: 'UNKNOWN_ERROR',
      message: 'Falta userId o congregationId para registrar el token push.',
    };
  }

  try {
    await ensureDefaultNotificationChannel();

    const permission = await getPushNotificationPermissionStatus();
    if (permission !== 'granted') {
      return {
        ok: false,
        reason: 'PERMISSION_DENIED',
        message: 'No se otorgo permiso para notificaciones push.',
      };
    }

    const Notifications = await loadExpoNotifications();
    if (!Notifications) {
      return {
        ok: false,
        reason: 'UNKNOWN_ERROR',
        message: 'No se pudo cargar expo-notifications.',
      };
    }

    const projectId = resolveProjectId();
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenResponse.data?.trim();

    if (!token) {
      return {
        ok: false,
        reason: 'UNKNOWN_ERROR',
        message: 'No se pudo obtener Expo Push Token.',
      };
    }

    await pushTokenRepository.savePushToken(userId, {
      kind: 'tokenDocument',
      tokenDocId: tokenToDocId(token),
      token,
      userId,
      congregationId,
      platform: Platform.OS,
      deviceName: Device.deviceName ?? Device.modelName ?? null,
      isActive: true,
    });

    return {
      ok: true,
      token,
    };
  } catch {
    return {
      ok: false,
      reason: 'UNKNOWN_ERROR',
      message: 'Error inesperado al registrar notificaciones push.',
    };
  }
};

/** Reobtiene el Expo token tras una rotación del token nativo. */
export const startExpoPushTokenListener = (
  register: () => Promise<void>
): (() => void) => {
  if (!canUseRemotePushNotifications) return () => {};

  let disposed = false;
  let subscription: PushTokenSubscription | null = null;

  void loadExpoNotifications().then((Notifications) => {
    if (disposed || !Notifications) return;
    subscription = Notifications.addPushTokenListener(() => {
      void register();
    });
  });

  return () => {
    disposed = true;
    subscription?.remove();
  };
};

/** Limpia notificaciones entregadas y el badge (logout o sesión inválida). */
export const clearDeliveredNotificationsAndBadge = async (): Promise<void> => {
  const Notifications = await loadExpoNotifications();
  if (!Notifications) return;

  try {
    await Promise.all([
      Notifications.dismissAllNotificationsAsync(),
      Notifications.setBadgeCountAsync(0),
    ]);
  } catch {
    // Best effort: el SO puede rechazarlo sin permisos.
  }
};

/** Refleja el conteo de no leídas en el badge nativo. Firestore sigue siendo la fuente canónica. */
export const syncNativeUnreadNotifications = async (unreadCount: number): Promise<void> => {
  const Notifications = await loadExpoNotifications();
  if (!Notifications) return;

  try {
    const normalizedCount = Math.max(0, unreadCount);
    await Notifications.setBadgeCountAsync(normalizedCount);
    if (normalizedCount === 0) {
      await Notifications.dismissAllNotificationsAsync();
    }
  } catch {
    // Capa de conveniencia; no bloquea la app.
  }
};
