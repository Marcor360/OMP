import React, { useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  type KeyboardAvoidingViewProps,
  View,
  StyleSheet,
  RefreshControl,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { ContentLayoutContext, useContentColumn, type ContentWidth } from '@/src/components/layout/content-width';
import { TourScrollView } from '@/src/features/guided-tour/components/TourScrollView';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

interface ScreenContainerProps {
  children: React.ReactNode;
  scrollable?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  padded?: boolean;
  /** Ancho máximo del contenido en pantallas grandes. */
  width?: ContentWidth;
  safeAreaEdges?: Edge[];
  keyboardAware?: boolean;
  keyboardVerticalOffset?: number;
}

/**
 * Wrapper estándar para todas las pantallas.
 * Maneja SafeArea, scroll opcional, refresh control, padding y ancho máximo.
 * Sin scroll propio, la lista de la pantalla aplica `useContentColumn` a su contenido.
 */
export function ScreenContainer({
  children,
  scrollable = true,
  refreshing = false,
  onRefresh,
  style,
  contentStyle,
  padded = true,
  width: contentWidth = 'list',
  safeAreaEdges = ['top', 'bottom'],
  keyboardAware = true,
  keyboardVerticalOffset = 0,
}: ScreenContainerProps) {
  const colors = useAppColors();
  const column = useContentColumn(contentWidth);
  const layout = useMemo(() => ({ width: contentWidth, padded }), [contentWidth, padded]);
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 1024;
  const styles = createStyles(colors, isWideWeb);
  const keyboardBehavior: KeyboardAvoidingViewProps['behavior'] =
    Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined;

  const inner = (
    <View style={[styles.inner, scrollable && column, padded && styles.padded, contentStyle]}>
      {children}
    </View>
  );

  const content = scrollable ? (
    <TourScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        ) : undefined
      }
    >
      {inner}
    </TourScrollView>
  ) : (
    inner
  );

  return (
    <ContentLayoutContext.Provider value={layout}>
      <SafeAreaView style={[styles.safe, style]} edges={safeAreaEdges}>
        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          enabled={keyboardAware}
          behavior={keyboardBehavior}
          keyboardVerticalOffset={keyboardVerticalOffset}
        >
          {content}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ContentLayoutContext.Provider>
  );
}

const createStyles = (colors: AppColorSet, isWideWeb: boolean) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: colors.backgroundDark,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
    },
    keyboardContainer: {
      flex: 1,
    },
    inner: {
      flex: 1,
      width: '100%',
    },
    padded: {
      padding: isWideWeb ? 24 : 16,
    },
  });
