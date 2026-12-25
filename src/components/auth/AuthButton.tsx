import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { ThemedText } from '@/src/components/themed-text';
import { type AppColors, useAppColors } from '@/src/styles';

interface AuthButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  busy?: boolean;
  disabled?: boolean;
}

export function AuthButton({ label, onPress, variant = 'primary', busy = false, disabled = false }: AuthButtonProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const isPrimary = variant === 'primary';
  const foreground = isPrimary ? colors.onPrimary : colors.textPrimary;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        isPrimary ? styles.primary : styles.secondary,
        (pressed || disabled) && styles.dimmed,
      ]}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...accessibilityStateProps({ disabled: disabled || busy, busy })}
    >
      {busy ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <ThemedText style={[styles.label, { color: foreground }]}>{label}</ThemedText>
      )}
    </Pressable>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    button: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderRadius: 12,
    },
    primary: {
      backgroundColor: colors.primary,
    },
    secondary: {
      borderWidth: 1,
      borderColor: colors.textDisabled,
    },
    dimmed: {
      opacity: 0.7,
    },
    label: {
      fontSize: 16,
      fontWeight: '700',
    },
  });
