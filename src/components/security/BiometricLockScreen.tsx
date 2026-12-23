import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { AuthButton } from '@/src/components/auth/AuthButton';
import { AuthShell } from '@/src/components/auth/AuthShell';
import { ThemedText } from '@/src/components/themed-text';
import { useAppLock } from '@/src/context/app-lock-context';
import { useAuth } from '@/src/context/auth-context';
import { useI18n } from '@/src/i18n';
import {
  authenticateLocally,
  getBiometricAvailability,
  isFaceUnlockOnly,
} from '@/src/services/security/biometric-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type ScreenState = 'checking' | 'prompting' | 'error' | 'unsupported';

export function BiometricLockScreen() {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { unlock } = useAppLock();
  const { user, logout } = useAuth();

  const [state, setState] = useState<ScreenState>('checking');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [usesFace, setUsesFace] = useState(false);
  const attemptInFlightRef = useRef(false);

  const attemptUnlock = async () => {
    if (attemptInFlightRef.current) return;
    attemptInFlightRef.current = true;
    setState('prompting');
    setErrorMessage(null);

    try {
      const availability = await getBiometricAvailability();
      if (!availability.hasHardware && !availability.isEnrolled) {
        setState('unsupported');
        return;
      }

      const result = await authenticateLocally({
        promptMessage: t('session.lock.promptMessage'),
        cancelLabel: t('session.lock.cancelLabel'),
      });

      if (result.success) {
        unlock();
        return;
      }

      if (result.reason === 'unavailable') {
        setState('unsupported');
        return;
      }

      const messageKey =
        result.reason === 'lockout'
          ? 'session.lock.errorLockout'
          : result.reason === 'canceled'
            ? 'session.lock.errorCanceled'
            : 'session.lock.errorFailed';
      setErrorMessage(t(messageKey));
      setState('error');
    } finally {
      attemptInFlightRef.current = false;
    }
  };

  useEffect(() => {
    void isFaceUnlockOnly().then(setUsesFace);
    void attemptUnlock();
    // Solo se intenta automaticamente una vez al montar esta pantalla (cada
    // bloqueo nuevo remonta el componente). Reintentos posteriores son manuales.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const isUnsupported = state === 'unsupported';
  const isChecking = state === 'checking' || state === 'prompting';
  const unlockLabel = t('session.lock.unlockButton');

  return (
    <AuthShell>
      <View style={styles.content}>
        <View>
          <ThemedText style={styles.title} accessibilityRole="header">
            {t(isUnsupported ? 'session.lock.unsupportedTitle' : 'session.lock.title')}
          </ThemedText>
          <ThemedText style={styles.description}>
            {t(isUnsupported ? 'session.lock.unsupportedDescription' : 'session.lock.description')}
          </ThemedText>
          {user?.email ? <ThemedText style={styles.account}>{user.email}</ThemedText> : null}
        </View>

        {isUnsupported ? null : (
          <Pressable
            style={({ pressed }) => [styles.unlock, pressed && styles.pressed]}
            onPress={() => void attemptUnlock()}
            disabled={isChecking}
            accessibilityRole="button"
            accessibilityLabel={unlockLabel}
            {...accessibilityStateProps({ disabled: isChecking, busy: isChecking })}
          >
            <View style={styles.unlockIcon}>
              {isChecking ? (
                <ActivityIndicator size="large" color={colors.onPrimary} />
              ) : (
                <Ionicons name={usesFace ? 'scan-outline' : 'finger-print'} size={60} color={colors.onPrimary} />
              )}
            </View>
            <ThemedText style={styles.unlockLabel}>{unlockLabel}</ThemedText>
            {errorMessage ? (
              <ThemedText style={styles.error} accessibilityLiveRegion="polite">{errorMessage}</ThemedText>
            ) : null}
          </Pressable>
        )}

        <AuthButton
          label={t('session.lock.logoutButton')}
          variant="secondary"
          onPress={() => void handleLogout()}
          busy={loggingOut}
        />
      </View>
    </AuthShell>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
      justifyContent: 'space-between',
      gap: 32,
    },
    title: {
      fontSize: 30,
      lineHeight: 36,
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    description: {
      marginTop: 4,
      color: colors.textMuted,
      fontSize: 16,
    },
    account: {
      marginTop: 12,
      fontSize: 15,
      fontWeight: '600',
    },
    unlock: {
      alignItems: 'center',
      gap: 14,
    },
    pressed: {
      opacity: 0.7,
    },
    unlockIcon: {
      width: 112,
      height: 112,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 56,
      backgroundColor: colors.primary,
    },
    unlockLabel: {
      color: colors.primary,
      fontSize: 17,
      fontWeight: '700',
    },
    error: {
      color: colors.error,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center',
    },
  });
