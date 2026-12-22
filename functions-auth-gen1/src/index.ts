import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { region } from 'firebase-functions/v1';
import { isSystemPrincipalUser } from '../../functions/src/user-protection.js';

if (getApps().length === 0) {
  initializeApp();
}

export const deleteUserProfileOnAuthDelete = region('us-central1')
  .auth.user()
  .onDelete(async (user) => {
    const uid = user.uid;
    if (!uid) return;

    try {
      const profileRef = getFirestore().collection('users').doc(uid);
      const profileSnap = await profileRef.get();

      if (
        profileSnap.exists &&
        isSystemPrincipalUser(profileSnap.data() as Record<string, unknown>)
      ) {
        logger.warn('Protected system principal auth user was deleted; preserving profile.', { uid });
        return;
      }

      await profileRef.delete();
    } catch (error) {
      logger.error('deleteUserProfileOnAuthDelete failed', { uid, error });
      throw error;
    }
  });
