import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { type AppColors, useAppColors } from '@/src/styles';

interface ImportButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

export function ImportButton({ label, onPress, variant = 'primary', disabled = false }: ImportButtonProps) {
  const styles = createStyles(useAppColors());
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      style={[styles.button, isPrimary && styles.primary, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <ThemedText style={[styles.text, isPrimary && styles.primaryText]}>{label}</ThemedText>
    </Pressable>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    button: {
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingVertical: 11,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    primary: { backgroundColor: colors.primary },
    disabled: { opacity: 0.45 },
    text: { fontSize: 14, fontWeight: '600', color: colors.primary },
    primaryText: { color: colors.onPrimary },
  });
