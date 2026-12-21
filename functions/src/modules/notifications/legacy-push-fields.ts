import { FieldValue } from 'firebase-admin/firestore';

/**
 * Campos donde versiones anteriores guardaban tokens push en /users/{uid}.
 * Ese documento lo leen admins y supervisores; un token de Expo permite
 * enviar notificaciones al dispositivo. Los tokens viven ahora solo en
 * /users/{uid}/pushTokens (lectura del propio usuario).
 */
export const LEGACY_PUSH_TOKEN_FIELDS = [
  'notificationTokens',
  'expoPushTokens',
  'pushTokens',
  'expoPushToken',
  'pushToken',
  'notificationToken',
] as const;

export const legacyPushFieldsPresent = (data: Record<string, unknown> | undefined): string[] =>
  data ? LEGACY_PUSH_TOKEN_FIELDS.filter((field) => field in data) : [];

/** Update que borra los campos heredados presentes; null si no hay nada que borrar. */
export const buildLegacyPushCleanup = (
  data: Record<string, unknown> | undefined
): Record<string, FieldValue> | null => {
  const present = legacyPushFieldsPresent(data);
  if (present.length === 0) return null;
  return Object.fromEntries(present.map((field) => [field, FieldValue.delete()]));
};
