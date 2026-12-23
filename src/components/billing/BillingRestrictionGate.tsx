import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { type EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n';
import { type AppColors, useAppColors } from '@/src/styles';
import { resolveBillingNotice, type BillingNotice } from '@/src/utils/billing/billing-notice';
import { useBlockingModal } from '@/src/utils/ui/blocking-modals';
import { canViewBilling } from '@/src/utils/users/billing-permissions';

/**
 * Aviso global de cobro para quien administra o paga. Las reglas y los
 * callables ya bloquean las escrituras administrativas; este aviso explica el
 * motivo antes de que el usuario se tope con un "sin permisos" generico.
 * Se muestra una vez por sesion y por estado (gracia o restringido).
 */
export function BillingRestrictionGate() {
  const { appUser, congregationAccess, isAdminOrSupervisor, isSessionValid } = useUser();
  const [dismissedKind, setDismissedKind] = useState<BillingNotice['kind'] | null>(null);

  const notice = isSessionValid
    ? resolveBillingNotice(congregationAccess?.billingRestriction, {
        isAdminOrSupervisor,
        canViewBilling: canViewBilling(appUser),
      })
    : null;

  if (!notice || dismissedKind === notice.kind) return null;

  return <BillingRestrictionModal notice={notice} onClose={() => setDismissedKind(notice.kind)} />;
}

function BillingRestrictionModal({
  notice,
  onClose,
}: {
  notice: BillingNotice;
  onClose: () => void;
}) {
  const colors = useAppColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, formatDate } = useI18n();
  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  useBlockingModal(true);

  const isRestricted = notice.kind === 'restricted';
  const accentColor = isRestricted ? colors.error : colors.warning;
  const accentBackground = isRestricted ? colors.errorLight : colors.warningLight;

  const message = isRestricted
    ? t('billing.notice.restrictedMessage')
    : notice.graceUntilMs !== null
      ? t('billing.notice.graceMessage', {
          date: formatDate(notice.graceUntilMs, { day: 'numeric', month: 'long', year: 'numeric' }),
        })
      : t('billing.notice.graceMessageNoDate');

  const handleOpenBilling = () => {
    onClose();
    router.push('/(protected)/billing');
  };

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible
    >
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert">
          <View style={styles.header}>
            <View style={[styles.iconWrap, { backgroundColor: accentBackground, borderColor: accentColor }]}>
              <Ionicons
                name={isRestricted ? 'lock-closed-outline' : 'time-outline'}
                size={26}
                color={accentColor}
              />
            </View>
            <View style={styles.headerText}>
              <ThemedText style={[styles.kicker, { color: accentColor }]}>
                {t(isRestricted ? 'billing.notice.restrictedKicker' : 'billing.notice.graceKicker')}
              </ThemedText>
              <ThemedText style={styles.title}>
                {t(isRestricted ? 'billing.notice.restrictedTitle' : 'billing.notice.graceTitle')}
              </ThemedText>
            </View>
          </View>

          <View style={styles.content}>
            <ThemedText style={styles.message}>{message}</ThemedText>
            {!notice.canOpenBilling ? (
              <ThemedText style={styles.hint}>{t('billing.notice.contactBilling')}</ThemedText>
            ) : null}
          </View>

          <View style={styles.footer}>
            {notice.canOpenBilling ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleOpenBilling}
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: accentColor },
                  pressed && styles.pressed,
                ]}
              >
                <ThemedText style={styles.buttonText}>{t('billing.notice.openBilling')}</ThemedText>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('billing.notice.dismissAccessibility')}
              onPress={onClose}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <ThemedText style={styles.secondaryButtonText}>{t('billing.notice.dismiss')}</ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: AppColors, insets: EdgeInsets) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 18,
      paddingTop: Math.max(insets.top + 12, 18),
      paddingBottom: Math.max(insets.bottom + 12, 18),
      backgroundColor: colors.overlay,
    },
    card: {
      width: '100%',
      maxWidth: 480,
      overflow: 'hidden',
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.backgroundMedium,
    },
    iconWrap: {
      width: 46,
      height: 46,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    headerText: { flex: 1, minWidth: 0 },
    kicker: {
      fontSize: 12,
      fontWeight: '800',
      marginBottom: 4,
      textTransform: 'uppercase',
    },
    title: { color: colors.textPrimary, fontSize: 19, fontWeight: '800', lineHeight: 25 },
    content: { padding: 20, gap: 10 },
    message: { color: colors.textSecondary, fontSize: 16, lineHeight: 24 },
    hint: { color: colors.textPrimary, fontSize: 15, fontWeight: '600', lineHeight: 22 },
    footer: {
      gap: 10,
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    button: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      paddingHorizontal: 18,
    },
    buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
    secondaryButton: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 18,
    },
    secondaryButtonText: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
    pressed: { opacity: 0.86 },
  });
