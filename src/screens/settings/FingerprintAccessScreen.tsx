import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { AuthButton } from '@/src/components/auth/AuthButton';
import { AuthTextField } from '@/src/components/auth/AuthTextField';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorState } from '@/src/components/common/ErrorState';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useToast } from '@/src/context/toast-context';
import { useI18n } from '@/src/i18n/index';
import {
  deletePasskey,
  getDevicePasskeyId,
  isPasskeyCanceled,
  isPasskeyServiceUnreachable,
  isPasskeySupported,
  listPasskeys,
  registerPasskey,
  type Passkey,
} from '@/src/services/auth/passkey-service';
import { type AppColors, useAppColors } from '@/src/styles';
import { describeError } from '@/src/utils/errors/error-text';
import { confirmAlert } from '@/src/utils/ui/alerts';

type AccessState = {
  supported: boolean;
  reachable: boolean;
  devicePasskeyId: string | null;
  passkeys: Passkey[];
};

const loadAccessState = async (): Promise<AccessState> => {
  const [supported, devicePasskeyId] = await Promise.all([isPasskeySupported(), getDevicePasskeyId()]);
  try {
    return { supported, reachable: true, devicePasskeyId, passkeys: await listPasskeys() };
  } catch (error) {
    // Que el equipo sea compatible no depende del servidor: su fallo no debe ocultarlo.
    if (supported && !isPasskeyServiceUnreachable(error)) throw error;
    return { supported, reachable: false, devicePasskeyId, passkeys: [] };
  }
};

/** Solo web: activa la huella en este equipo y administra los demás. */
export function FingerprintAccessScreen() {
  const colors = useAppColors();
  const column = useContentColumn('form');
  const styles = createStyles(colors);
  const { t, formatDate } = useI18n();
  const { showToast } = useToast();
  const [access, setAccess] = useState<AccessState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string>();
  const [registering, setRegistering] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setAccess(await loadAccessState());
      setLoadError(null);
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleRegister = async () => {
    if (!password) {
      setFormError(t('auth.validation.passwordRequired'));
      return;
    }
    setFormError(undefined);
    setRegistering(true);
    try {
      await registerPasskey(password);
      setPassword('');
      showToast(t('settings.fingerprint.enabled'), 'success');
      await refresh();
    } catch (error) {
      setFormError(isPasskeyCanceled(error) ? t('settings.fingerprint.canceled') : describeError(error));
    } finally {
      setRegistering(false);
    }
  };

  const handleRemove = async ({ id }: Passkey) => {
    const confirmed = await confirmAlert({
      title: t('settings.fingerprint.removeTitle'),
      message: t('settings.fingerprint.removeMessage'),
      confirmLabel: t('settings.fingerprint.remove'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!confirmed) return;

    setRemovingId(id);
    try {
      await deletePasskey(id);
      await refresh();
    } catch (error) {
      showToast(describeError(error), 'error');
    } finally {
      setRemovingId(null);
    }
  };

  const describeUse = ({ createdAt, lastUsedAt }: Passkey): string => {
    const date = lastUsedAt ?? createdAt;
    if (date === null) return '';
    return t(lastUsedAt ? 'settings.fingerprint.lastUsed' : 'settings.fingerprint.addedOn', {
      date: formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' }),
    });
  };

  const isEnabledHere = access?.passkeys.some(({ id }) => id === access.devicePasskeyId) ?? false;

  const renderAccess = ({ supported, reachable }: AccessState) => {
    if (!supported) {
      return (
        <EmptyState
          icon="finger-print"
          title={t('settings.fingerprint.unsupportedTitle')}
          description={t('settings.fingerprint.unsupported')}
          actionLabel={t('settings.fingerprint.checkAgain')}
          onAction={() => void refresh()}
        />
      );
    }
    if (!reachable) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          title={t('settings.fingerprint.unavailableTitle')}
          description={t('settings.fingerprint.unavailable')}
          actionLabel={t('common.retry')}
          onAction={() => void refresh()}
        />
      );
    }
    if (isEnabledHere) {
      return (
        <View style={styles.status}>
          <Ionicons name="checkmark-circle" size={24} color={colors.success} />
          <ThemedText style={styles.statusText}>{t('settings.fingerprint.enabledHere')}</ThemedText>
        </View>
      );
    }
    return (
      <View style={styles.form}>
        <AuthTextField
          password
          label={t('settings.fingerprint.password')}
          error={formError}
          value={password}
          onChangeText={(value) => { setPassword(value); setFormError(undefined); }}
          autoComplete="current-password"
          returnKeyType="done"
          onSubmitEditing={() => void handleRegister()}
          editable={!registering}
        />
        <AuthButton
          label={t('settings.fingerprint.enable')}
          icon="finger-print"
          onPress={() => void handleRegister()}
          busy={registering}
        />
        <ThemedText style={styles.muted}>{t('settings.fingerprint.sharedWarning')}</ThemedText>
      </View>
    );
  };

  return (
    <ScreenContainer width="form" scrollable={false} padded={false}>
      <PageHeader title={t('settings.screen.fingerprint')} showBack />
      {loadError ? <ErrorState message={loadError} onRetry={() => void refresh()} /> : null}
      {!access && !loadError ? <LoadingState message={t('common.loading')} /> : null}
      {access && !loadError ? (
        <ScrollView contentContainerStyle={[styles.content, column]} keyboardShouldPersistTaps="handled">
          {access.supported && access.reachable ? (
            <ThemedText style={styles.description}>{t('settings.fingerprint.description')}</ThemedText>
          ) : null}
          {renderAccess(access)}

          {access.passkeys.length > 0 ? (
            <View>
              <ThemedText style={styles.listTitle}>{t('settings.fingerprint.devices')}</ThemedText>
              {access.passkeys.map((passkey) => {
                const name = passkey.label || t('settings.fingerprint.unknownDevice');
                return (
                  <View key={passkey.id} style={styles.device}>
                    <Ionicons name="desktop-outline" size={22} color={colors.primary} />
                    <View style={styles.deviceText}>
                      <ThemedText style={styles.deviceName}>
                        {passkey.id === access.devicePasskeyId ? t('settings.fingerprint.thisDevice', { name }) : name}
                      </ThemedText>
                      <ThemedText style={styles.muted}>{describeUse(passkey)}</ThemedText>
                    </View>
                    <TouchableOpacity
                      style={styles.remove}
                      onPress={() => void handleRemove(passkey)}
                      disabled={removingId !== null}
                      accessibilityRole="button"
                      accessibilityLabel={t('settings.fingerprint.removeDevice', { name })}
                      {...accessibilityStateProps({ disabled: removingId !== null, busy: removingId === passkey.id })}
                    >
                      <ThemedText style={styles.removeText}>{t('settings.fingerprint.remove')}</ThemedText>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      ) : null}
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
      gap: 24,
      padding: 16,
    },
    description: {
      color: colors.textSecondary,
      fontSize: 16,
    },
    form: {
      gap: 16,
    },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    statusText: {
      flex: 1,
      fontWeight: '600',
    },
    muted: {
      color: colors.textMuted,
      fontSize: 14,
      lineHeight: 20,
    },
    listTitle: {
      marginBottom: 4,
      fontSize: 18,
      fontWeight: '700',
    },
    device: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    deviceText: {
      flex: 1,
    },
    deviceName: {
      fontWeight: '600',
    },
    remove: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 8,
    },
    removeText: {
      color: colors.error,
      fontSize: 15,
      fontWeight: '600',
    },
  });
