import { canUseRemotePushNotifications } from '@/src/utils/runtime';

export type NotificationsModule = typeof import('expo-notifications');

let modulePromise: Promise<NotificationsModule | null> | null = null;

/** Carga expo-notifications solo donde hay push remoto; devuelve null en web y Expo Go. */
export const loadExpoNotifications = async (): Promise<NotificationsModule | null> => {
  if (!canUseRemotePushNotifications) return null;

  modulePromise ??= import('expo-notifications').catch(() => null);
  return modulePromise;
};
