import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { AuthButton } from '@/src/components/auth/AuthButton';
import { AuthErrorBanner } from '@/src/components/auth/AuthErrorBanner';
import { AuthShell } from '@/src/components/auth/AuthShell';
import { AuthTextField } from '@/src/components/auth/AuthTextField';
import { ThemedText } from '@/src/components/themed-text';
import { useAuth } from '@/src/hooks/use-auth';
import { type AppTranslationKey, useI18n } from '@/src/i18n/index';
import { getDevicePasskeyId, isPasskeyCanceled, isPasskeySupported } from '@/src/services/auth/passkey-service';
import { getBiometricAvailability } from '@/src/services/security/biometric-service';
import { type AppColors, useAppColors } from '@/src/styles';
import { type LoginValidationErrors } from '@/src/types/auth.types';
import { isValidLoginEmail } from '@/src/utils/auth-validation';
import { describeError } from '@/src/utils/errors/error-text';
import { mapAuthError } from '@/src/utils/firebase-auth-errors';

/** `ready`: la huella ya se activó en este navegador. Los demás casos solo cambian la ayuda. */
type FingerprintAccess = 'none' | 'ready' | 'available-web' | 'unlocks-app';

const HINT_KEYS = {
  'available-web': 'auth.passkey.hint',
  'unlocks-app': 'auth.biometric.hint',
} as const satisfies Partial<Record<FingerprintAccess, AppTranslationKey>>;

const detectFingerprintAccess = async (): Promise<FingerprintAccess> => {
  const { isEnrolled } = await getBiometricAvailability();
  if (isEnrolled) return 'unlocks-app';
  if (!(await isPasskeySupported())) return 'none';
  return (await getDevicePasskeyId()) ? 'ready' : 'available-web';
};

export function LoginScreen() {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { login, loginWithPasskey } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<'password' | 'passkey' | null>(null);
  const [errors, setErrors] = useState<LoginValidationErrors>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [access, setAccess] = useState<FingerprintAccess>('none');
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const refreshAccess = async () => setAccess(await detectFingerprintAccess().catch(() => 'none' as const));

  useEffect(() => {
    void refreshAccess();
  }, []);

  const validateForm = (): boolean => {
    const nextErrors: LoginValidationErrors = {
      ...(isValidLoginEmail(email) ? {} : { email: t('auth.validation.emailInvalid') }),
      ...(password ? {} : { password: t('auth.validation.passwordRequired') }),
    };
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleLogin = async () => {
    setAuthError(null);
    if (pending || !validateForm()) return;

    setPending('password');
    try {
      await login(email.trim(), password);
      // La navegación se maneja en el layout raíz.
    } catch (error) {
      const mappedError = mapAuthError(error);
      if (mappedError.target === 'email') setErrors({ email: t(mappedError.messageKey) });
      else setAuthError(mappedError.message);
    } finally {
      setPending(null);
    }
  };

  const handlePasskeyLogin = async () => {
    setAuthError(null);
    setPending('passkey');
    try {
      await loginWithPasskey();
    } catch (error) {
      if (!isPasskeyCanceled(error)) setAuthError(describeError(error));
      // Si la huella ya no es válida, el botón deja de mostrarse.
      await refreshAccess();
    } finally {
      setPending(null);
    }
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    setAuthError(null);
    setErrors((current) => ({ ...current, email: undefined }));
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    setAuthError(null);
    setErrors((current) => ({ ...current, password: undefined }));
  };

  const hasPasskey = access === 'ready';

  return (
    <AuthShell>
      <View>
        <ThemedText style={styles.title} accessibilityRole="header">{t('auth.login.title')}</ThemedText>
        <ThemedText style={styles.subtitle}>{t('auth.login.subtitle')}</ThemedText>
      </View>

      {authError ? (
        <AuthErrorBanner
          message={authError}
          dismissLabel={t('auth.login.error.dismiss')}
          onDismiss={() => setAuthError(null)}
        />
      ) : null}

      {hasPasskey ? (
        <>
          <AuthButton
            label={t('auth.passkey.submit')}
            icon="finger-print"
            onPress={() => void handlePasskeyLogin()}
            busy={pending === 'passkey'}
            disabled={pending === 'password'}
          />
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <ThemedText style={styles.dividerText}>{t('auth.passkey.orPassword')}</ThemedText>
            <View style={styles.dividerLine} />
          </View>
        </>
      ) : null}

      <AuthTextField
        label={t('auth.login.email')}
        placeholder={t('auth.login.emailExample')}
        error={errors.email}
        value={email}
        onChangeText={handleEmailChange}
        autoComplete="email"
        keyboardType="email-address"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!pending}
      />
      <AuthTextField
        ref={passwordRef}
        password
        label={t('auth.login.password')}
        placeholder="********"
        error={errors.password}
        value={password}
        onChangeText={handlePasswordChange}
        autoComplete="current-password"
        returnKeyType="done"
        onSubmitEditing={() => void handleLogin()}
        editable={!pending}
      />
      <AuthButton
        label={t('auth.login.submit')}
        variant={hasPasskey ? 'secondary' : 'primary'}
        onPress={() => void handleLogin()}
        busy={pending === 'password'}
        disabled={pending === 'passkey'}
      />

      {access === 'available-web' || access === 'unlocks-app' ? (
        <View style={styles.hint}>
          <Ionicons name="finger-print" size={22} color={colors.primary} />
          <ThemedText style={styles.hintText}>{t(HINT_KEYS[access])}</ThemedText>
        </View>
      ) : null}
    </AuthShell>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    title: {
      fontSize: 30,
      lineHeight: 36,
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    subtitle: {
      marginTop: 4,
      color: colors.textMuted,
      fontSize: 16,
    },
    divider: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border,
    },
    dividerText: {
      color: colors.textMuted,
      fontSize: 14,
      lineHeight: 20,
    },
    hint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    hintText: {
      flex: 1,
      color: colors.textMuted,
      fontSize: 14,
      lineHeight: 20,
    },
  });
