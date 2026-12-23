import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { type EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';

import appIcon from '@/assets/images/icon.png';
import { WeekBoard } from '@/src/components/auth/WeekBoard';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { BrandPalette, type AppColors, useAppColors } from '@/src/styles';

const WIDE_LAYOUT_MIN_WIDTH = 900;

/** Marco del login y del desbloqueo: franja con la semana en el teléfono, panel lateral en pantallas anchas. */
export function AuthShell({ children }: { children: ReactNode }) {
  const colors = useAppColors();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const isWide = useWindowDimensions().width >= WIDE_LAYOUT_MIN_WIDTH;
  const styles = createStyles(colors, insets);

  const brand = (
    <View style={styles.brand}>
      <View style={styles.logo}>
        <Image source={appIcon} style={styles.logoImage} accessibilityIgnoresInvertColors alt="" />
      </View>
      <ThemedText style={styles.brandName}>{t('auth.brand.name')}</ThemedText>
    </View>
  );

  const form = (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={isWide ? styles.wideContent : styles.narrowContent}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    >
      {isWide ? null : (
        <View style={styles.band}>
          {brand}
          <WeekBoard />
        </View>
      )}
      <View style={[styles.form, isWide ? styles.wideForm : styles.sheet]}>{children}</View>
    </ScrollView>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {isWide ? (
        <View style={styles.panel}>
          {brand}
          <ThemedText style={styles.headline}>{t('auth.brand.headline')}</ThemedText>
          <WeekBoard showLanes />
        </View>
      ) : null}
      {form}
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: AppColors, insets: EdgeInsets) =>
  StyleSheet.create({
    container: {
      flex: 1,
      flexDirection: 'row',
      backgroundColor: colors.backgroundLight,
    },
    panel: {
      width: '44%',
      maxWidth: 680,
      justifyContent: 'space-between',
      gap: 32,
      paddingHorizontal: 56,
      paddingVertical: 48,
      backgroundColor: BrandPalette.deepBlue,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    // El PNG trae un margen blanco: se amplía y se recorta con el radio del icono.
    logo: {
      width: 40,
      height: 40,
      borderRadius: 9,
      overflow: 'hidden',
    },
    logoImage: {
      width: 44,
      height: 44,
      margin: -2,
    },
    brandName: {
      color: BrandPalette.white,
      fontSize: 18,
      fontWeight: '700',
    },
    headline: {
      maxWidth: 460,
      color: BrandPalette.white,
      fontSize: 44,
      lineHeight: 50,
      fontWeight: '800',
      letterSpacing: -1,
    },
    scroll: {
      flex: 1,
    },
    wideContent: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 48,
    },
    narrowContent: {
      flexGrow: 1,
      backgroundColor: BrandPalette.deepBlue,
    },
    band: {
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
      gap: 20,
      paddingTop: insets.top + 20,
      paddingBottom: 20,
      paddingLeft: insets.left + 20,
      paddingRight: insets.right + 20,
    },
    form: {
      width: '100%',
      gap: 20,
    },
    wideForm: {
      maxWidth: 400,
    },
    sheet: {
      flexGrow: 1,
      paddingTop: 28,
      paddingBottom: insets.bottom + 28,
      paddingLeft: insets.left + 24,
      paddingRight: insets.right + 24,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      backgroundColor: colors.backgroundLight,
    },
  });
