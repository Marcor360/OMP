import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { AuthButton } from '@/src/components/auth/AuthButton';
import { AuthErrorBanner } from '@/src/components/auth/AuthErrorBanner';
import { AuthShell } from '@/src/components/auth/AuthShell';
import { AuthTextField } from '@/src/components/auth/AuthTextField';
import { ThemedText } from '@/src/components/themed-text';
import { useAuth } from '@/src/hooks/use-auth';
import { useI18n } from '@/src/i18n/index';
import { getBiometricAvailability } from '@/src/services/security/biometric-service';
import { type AppColors, useAppColors } from '@/src/styles';
import { type LoginValidationErrors } from '@/src/types/auth.types';
import { isValidLoginEmail } from '@/src/utils/auth-validation';
import { mapAuthError } from '@/src/utils/firebase-auth-errors';

export function LoginScreen() {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<LoginValidationErrors>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [unlocksWithBiometrics, setUnlocksWithBiometrics] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Solo la app del teléfono: en la web no hay datos biométricos.
  useEffect(() => {
    void getBiometricAvailability().then(({ isEnrolled }) => setUnlocksWithBiometrics(isEnrolled));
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

    setPending(true);
    try {
      await login(email.trim(), password);
      // La navegación se maneja en el layout raíz.
    } catch (error) {
      const mappedError = mapAuthError(error);
      if (mappedError.target === 'email') setErrors({ email: t(mappedError.messageKey) });
      else setAuthError(mappedError.message);
    } finally {
      setPending(false);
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

  return (
    <AuthShell>
      <View>
        <ThemedText style={styles.title} heading={1}>{t('auth.login.title')}</ThemedText>
        <ThemedText style={styles.subtitle}>{t('auth.login.subtitle')}</ThemedText>
      </View>

      {authError ? (
        <AuthErrorBanner
          message={authError}
          dismissLabel={t('auth.login.error.dismiss')}
          onDismiss={() => setAuthError(null)}
        />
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
        onPress={() => void handleLogin()}
        busy={pending}
      />

      {unlocksWithBiometrics ? (
        <View style={styles.hint}>
          <Ionicons name="finger-print" size={22} color={colors.primary} />
          <ThemedText style={styles.hintText}>{t('auth.biometric.hint')}</ThemedText>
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
