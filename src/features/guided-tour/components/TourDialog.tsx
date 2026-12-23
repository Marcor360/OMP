import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useReduceMotion } from '@/src/features/guided-tour/hooks/use-reduce-motion';
import { useAppColors } from '@/src/styles';

type Props = {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  message: string;
  hint?: string;
  /** Botón atrás de Android y Escape. */
  onDismiss: () => void;
  children: ReactNode;
  testID: string;
};

export function TourDialog({ icon, title, message, hint, onDismiss, children, testID }: Props) {
  const colors = useAppColors();
  const reduceMotion = useReduceMotion();

  return (
    <Modal
      animationType={reduceMotion ? 'none' : 'fade'}
      navigationBarTranslucent
      onRequestClose={onDismiss}
      statusBarTranslucent
      transparent
      visible
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View
          accessibilityViewIsModal
          aria-label={title}
          role="dialog"
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          testID={testID}
        >
          <ScrollView contentContainerStyle={styles.content}>
            <View style={[styles.icon, { backgroundColor: colors.infoLight }]}>
              <Ionicons name={icon} size={26} color={colors.primary} />
            </View>
            <ThemedText accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
              {title}
            </ThemedText>
            <ThemedText style={[styles.message, { color: colors.textSecondary }]}>{message}</ThemedText>
            {hint ? <ThemedText style={[styles.hint, { color: colors.textMuted }]}>{hint}</ThemedText> : null}
            <View style={styles.actions}>{children}</View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 28 },
  card: { width: '100%', maxWidth: 440, maxHeight: '100%', borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  content: { alignItems: 'center', gap: 12, padding: 22 },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '800', textAlign: 'center' },
  message: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  hint: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: 8, marginTop: 6 },
});
