import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentRef, type Ref, useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { type AppColors, useAppColors } from '@/src/styles';

interface AuthTextFieldProps extends Omit<TextInputProps, 'style' | 'secureTextEntry'> {
  label: string;
  error?: string;
  /** Oculta el texto y agrega el botón para mostrarlo. */
  password?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function AuthTextField({ label, error, password = false, ref, onFocus, onBlur, ...inputProps }: AuthTextFieldProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.container}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      <View style={[styles.field, focused && styles.focused, error ? styles.invalid : null]}>
        <TextInput
          {...inputProps}
          ref={ref}
          style={styles.input}
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={password && !visible}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        />
        {password ? (
          <TouchableOpacity
            style={styles.toggle}
            onPress={() => setVisible((current) => !current)}
            accessibilityRole="button"
            accessibilityLabel={t(visible ? 'auth.password.hide' : 'auth.password.show')}
          >
            <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? (
        <ThemedText style={styles.error} accessibilityLiveRegion="polite">{error}</ThemedText>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: {
      gap: 6,
    },
    label: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '600',
    },
    field: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderRadius: 12,
      borderColor: colors.textDisabled,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    focused: {
      borderColor: colors.primary,
      boxShadow: `0 0 0 3px ${colors.primary}40`,
    },
    invalid: {
      borderColor: colors.error,
    },
    input: {
      flex: 1,
      alignSelf: 'stretch',
      paddingHorizontal: 14,
      fontSize: 16,
      color: colors.textPrimary,
      outlineWidth: 0,
    },
    toggle: {
      width: 48,
      alignSelf: 'stretch',
      alignItems: 'center',
      justifyContent: 'center',
    },
    error: {
      color: colors.error,
      fontSize: 13,
      lineHeight: 18,
    },
  });
