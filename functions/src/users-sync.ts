import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { unavailabilityRef } from './planning-schedules/unavailability.js';
import { deleteAllPasskeys } from './users/passkeys.js';
import { isSystemPrincipalUser } from './user-protection.js';

const isAuthUserNotFound = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const code = 'code' in error ? String(error.code) : '';
  return code === "auth/user-not-found";
};

export const deleteAuthUserOnProfileDelete = onDocumentDeleted(
  { region: 'us-central1', document: 'users/{uid}' },
  async (event) => {
    const uid = event.params.uid;
    const deletedProfile = event.data?.data() as Record<string, unknown> | undefined;

    try {
      if (deletedProfile && isSystemPrincipalUser(deletedProfile)) {
        logger.warn('Protected system principal profile deletion detected; restoring profile.', { uid });
        await getFirestore().collection('users').doc(uid).set({
          ...deletedProfile,
          restoredAfterProtectedDeleteAt: new Date().toISOString(),
        });
        return;
      }

      const congregationId = deletedProfile?.congregationId;
      if (typeof congregationId === 'string' && congregationId) {
        await unavailabilityRef(getFirestore().collection('congregations').doc(congregationId), uid).delete();
      }

      await Promise.all([deleteAllPasskeys(uid), getAuth().deleteUser(uid)]);
    } catch (error) {
      if (isAuthUserNotFound(error)) {
        return;
      }

      logger.error('deleteAuthUserOnProfileDelete failed', { uid, error });
      throw error;
    }
  }
);
