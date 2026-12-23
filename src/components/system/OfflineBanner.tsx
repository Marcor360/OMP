import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { type EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/src/components/themed-text';
import { useIsOffline } from '@/src/hooks/use-is-offline';
import { useI18n } from '@/src/i18n';
import { type AppColors, useAppColors } from '@/src/styles';

/** Franja superior que desplaza el contenido, sin taparlo, mientras no hay conexión. */
export function OfflineBanner() {
  const isOffline = useIsOffline();
  const { t } = useI18n();
  const colors = useAppColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const title = t('network.offline.title');
  const message = t('network.offline.message');

  // iOS no anuncia accessibilityLiveRegion.
  useEffect(() => {
    if (isOffline && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(`${title}. ${message}`);
    }
  }, [isOffline, message, title]);

  if (!isOffline) return null;

  return (
    <View
      accessible
      accessibilityLabel={`${title}. ${message}`}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={styles.banner}
    >
      <Ionicons name="cloud-offline-outline" size={20} color={colors.warning} />
      <View style={styles.text}>
        <ThemedText style={styles.title}>{title}</ThemedText>
        <ThemedText style={styles.message}>{message}</ThemedText>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors, insets: EdgeInsets) =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingTop: insets.top + 8,
      paddingBottom: 8,
      paddingLeft: insets.left + 16,
      paddingRight: insets.right + 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.warning,
      backgroundColor: colors.warningLight,
    },
    text: { flex: 1, minWidth: 0 },
    title: { color: colors.textPrimary, fontSize: 14, fontWeight: '700', lineHeight: 19 },
    message: { color: colors.textPrimary, fontSize: 13, lineHeight: 18 },
  });
