import { useEffect, useState } from 'react';
import { serverTimestamp, updateDoc } from 'firebase/firestore';

import {
  readNotificationPreferences,
  type NotificationPreferenceField,
  type NotificationPreferences,
} from '@/functions/src/shared/notification-preferences';
import { useToast } from '@/src/context/toast-context';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import { userDocRef } from '@/src/lib/firebase/refs';

interface UseNotificationPreferencesResult {
  preferences: NotificationPreferences;
  /** Sin sesión o con otro cambio guardándose. */
  locked: boolean;
  setPreference: (field: NotificationPreferenceField, nextValue: boolean) => Promise<void>;
}

export function useNotificationPreferences(): UseNotificationPreferencesResult {
  const { appUser, uid } = useUser();
  const { showToast } = useToast();
  const { t } = useI18n();
  const [preferences, setPreferences] = useState(() => readNotificationPreferences(appUser));
  const [saving, setSaving] = useState(false);
  const locked = saving || !uid;

  useEffect(() => {
    setPreferences(readNotificationPreferences(appUser));
  }, [appUser]);

  const setPreference = async (field: NotificationPreferenceField, nextValue: boolean): Promise<void> => {
    if (!uid || saving) return;

    const previousValue = preferences[field];
    setPreferences((current) => ({ ...current, [field]: nextValue }));
    setSaving(true);

    try {
      await updateDoc(userDocRef(uid), { [field]: nextValue, updatedAt: serverTimestamp() });
    } catch {
      setPreferences((current) => ({ ...current, [field]: previousValue }));
      showToast(t('settings.notifications.saveError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return { preferences, locked, setPreference };
}
