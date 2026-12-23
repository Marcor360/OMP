import { signInWithCustomToken, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';

import { auth } from '@/src/config/firebase/firebase';
import { detachCurrentPushInstallation, resumePushInstallation } from '@/src/services/notifications/push-installation-client';
import { clearDeliveredNotificationsAndBadge } from '@/src/services/notifications/push-notifications.service';
import { LoginCredentials } from '@/src/types/auth.types';

/**
 * Inicia sesión con email y password.
 * Los errores de Firebase se propagan tal cual; el mapeo a mensaje de usuario
 * vive en src/utils/firebase-auth-errors.ts.
 */
export const loginWithEmail = async (credentials: LoginCredentials): Promise<User> => {
  const userCredential = await signInWithEmailAndPassword(
    auth,
    credentials.email,
    credentials.password
  );
  resumePushInstallation(userCredential.user.uid);
  return userCredential.user;
};

/** Abre la sesión con el token que entrega el servidor tras comprobar la huella. */
export const loginWithToken = async (token: string): Promise<User> => {
  const { user } = await signInWithCustomToken(auth, token);
  resumePushInstallation(user.uid);
  return user;
};

/**
 * Cierra sesión del usuario actual.
 */
export const logout = async (): Promise<void> => {
  const uid = auth.currentUser?.uid;
  if (uid) {
    await detachCurrentPushInstallation(uid).catch(() => undefined);
    void clearDeliveredNotificationsAndBadge().catch(() => undefined);
  }
  await signOut(auth);
};
