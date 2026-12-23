import React from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ThemedText } from '@/src/components/themed-text';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { useDocumentTitle } from '@/src/hooks/use-document-title';
import { useOptionalI18n } from '@/src/i18n/index';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  fallbackRoute?: string;
  actions?: React.ReactNode;
  rightAction?: React.ReactNode;
  /** Por debajo de este ancho, las acciones pasan a su propia fila bajo el título. */
  stackActionsBelow?: number;
  style?: ViewStyle;
}

export function PageHeader({
  title,
  subtitle,
  showBack = false,
  fallbackRoute,
  actions,
  rightAction,
  stackActionsBelow = 0,
  style,
}: PageHeaderProps) {
  const router = useRouter();
  useDocumentTitle(title);
  const colors = useAppColors();
  const styles = createStyles(colors);
  const i18n = useOptionalI18n();
  const { width } = useWindowDimensions();
  const stackActions = width < stackActionsBelow;
  const headerAction = actions ?? rightAction;
  const handleBack = () => {
    if (router.canGoBack?.()) {
      router.back();
      return;
    }

    router.replace((fallbackRoute ?? '/(protected)/(tabs)') as never);
  };

  return (
    <View style={[styles.container, stackActions && styles.containerStacked, style]}>
      <View style={[styles.left, !stackActions && styles.leftInline]}>
        {showBack && (
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={i18n?.t('common.back') ?? "Volver"}
          >
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
        )}
        <View style={styles.titleBlock}>
          <ThemedText style={styles.title} numberOfLines={2} heading={1}>
            {title}
          </ThemedText>
          {subtitle ? (
            <ThemedText style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
      </View>
      {headerAction ? <View style={stackActions ? styles.actionsStacked : styles.actions}>{headerAction}</View> : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colors.backgroundDark,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      minHeight: 60,
    },
    containerStacked: {
      flexDirection: 'column',
      alignItems: 'stretch',
      gap: 12,
    },
    left: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    leftInline: {
      flex: 1,
    },
    backButton: {
      padding: 10,
      marginLeft: -10,
      marginVertical: -6,
      marginRight: -2,
    },
    titleBlock: {
      flex: 1,
    },
    title: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
      lineHeight: 24,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 2,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginLeft: 8,
    },
    actionsStacked: {
      alignItems: 'flex-start',
    },
  });
