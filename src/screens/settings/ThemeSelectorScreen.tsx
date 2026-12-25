import React from 'react';
import { ScrollView, View, StyleSheet, TouchableOpacity } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ThemedText } from '@/src/components/themed-text';
import { useAppTheme, type ThemeMode } from '@/src/context/theme-context';
import { type AppTranslationKey, useI18n } from '@/src/i18n/index';
import { useAppColors } from '@/src/styles';

const THEME_OPTIONS: {
  mode: ThemeMode;
  icon: keyof typeof Ionicons.glyphMap;
  labelKey: AppTranslationKey;
}[] = [
  { mode: 'system', icon: 'phone-portrait-outline', labelKey: 'theme.option.system' },
  { mode: 'light', icon: 'sunny-outline', labelKey: 'theme.option.light' },
  { mode: 'dark', icon: 'moon-outline', labelKey: 'theme.option.dark' },
];

export function ThemeSelectorScreen() {
  const { themeMode, setThemeMode } = useAppTheme();
  const { t } = useI18n();
  const colors = useAppColors();
  const column = useContentColumn('form');
  const styles = createStyles(colors);

  const handleSelectTheme = async (mode: ThemeMode) => {
    await setThemeMode(mode);
  };

  return (
    <ScreenContainer scrollable={false} padded={false} width="form">
      <PageHeader title={t('settings.screen.theme')} showBack />
      <ScrollView contentContainerStyle={[styles.container, column]} showsVerticalScrollIndicator={false}>
        {/* Descripción */}
        <ThemedText style={styles.description} type="subtitle">
          {t('theme.description')}
        </ThemedText>

        {/* Opciones de tema */}
        <View style={styles.optionsContainer}>
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeMode === option.mode;

            return (
              <TouchableOpacity
                key={option.mode}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => handleSelectTheme(option.mode)}
                activeOpacity={0.7}
                accessibilityRole="button"
              >
                <View style={styles.optionLeft}>
                  <View
                    style={[
                      styles.iconContainer,
                      {
                        backgroundColor: isSelected
                          ? `${colors.primary}20`
                          : `${colors.primary}10`,
                      },
                    ]}
                  >
                    <Ionicons
                      name={option.icon}
                      size={22}
                      color={isSelected ? colors.primary : colors.textSecondary}
                    />
                  </View>
                  <ThemedText style={styles.optionLabel}>
                    {t(option.labelKey)}
                  </ThemedText>
                </View>

                {isSelected && (
                  <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Información adicional */}
        <View style={styles.infoContainer}>
          <ThemedText style={styles.infoText} type="default">
            {t(`theme.info.${themeMode}`)}
          </ThemedText>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const createStyles = (colors: ReturnType<typeof useAppColors>) =>
  StyleSheet.create({
    container: {
      flexGrow: 1,
      gap: 24,
      padding: 16,
    },
    description: {
      fontSize: 15,
      color: colors.textSecondary,
      paddingHorizontal: 4,
    },
    optionsContainer: {
      gap: 12,
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: 12,
      borderWidth: 1,
    },
    optionLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    iconContainer: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionLabel: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    infoContainer: {
      marginTop: 8,
      paddingHorizontal: 12,
    },
    infoText: {
      fontSize: 13,
      color: colors.textMuted,
      lineHeight: 20,
    },
  });
