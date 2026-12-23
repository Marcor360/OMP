import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import type { TourTargetId } from '@/src/features/guided-tour/model/tour-target-ids';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { useAppColors } from '@/src/styles';
import {
  createUserFormStyles,
} from '@/src/screens/users/user-form/components/user-form.styles';

export function Field({
  label,
  error,
  tourTarget,
  children,
}: {
  label: string;
  error?: string;
  tourTarget?: TourTargetId;
  children: React.ReactNode;
}) {
  const colors = useAppColors();
  const styles = createUserFormStyles(colors);

  const target = useTourTarget(tourTarget);

  return (
    <View {...target} style={styles.fieldWrap}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      {children}
      {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
    </View>
  );
}

export function ToggleChip({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const colors = useAppColors();
  const styles = createUserFormStyles(colors);

  return (
    <TouchableOpacity
      style={[
        styles.departmentChip,
        selected && styles.departmentChipActive,
        disabled && styles.departmentChipDisabled,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
      disabled={disabled}
      accessibilityRole="button"
      {...accessibilityStateProps({ selected: selected })}
    >
      <ThemedText
        style={[
          styles.departmentChipText,
          selected && styles.departmentChipTextActive,
          disabled && styles.departmentChipTextDisabled,
        ]}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

export function PasswordInput({
  label,
  value,
  onChangeText,
  placeholder,
  visible,
  onToggleVisibility,
  onCopy,
  hasError,
  editable,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  visible: boolean;
  onToggleVisibility: () => void;
  onCopy?: () => void;
  hasError: boolean;
  editable: boolean;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createUserFormStyles(colors);

  return (
    <View style={[styles.passwordWrap, hasError && styles.inputError]}>
      <TextInput
        style={styles.passwordInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={label}
        placeholderTextColor={colors.textDisabled}
        secureTextEntry={!visible}
        autoCapitalize="none"
        editable={editable}
      />
      <TouchableOpacity style={styles.eyeButton} onPress={onToggleVisibility} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={t(visible ? 'auth.password.hide' : 'auth.password.show')}>
        <Ionicons
          name={visible ? 'eye-off-outline' : 'eye-outline'}
          size={18}
          color={colors.textMuted}
        />
      </TouchableOpacity>
      {onCopy ? (
        <TouchableOpacity
          style={styles.eyeButton}
          onPress={onCopy}
          activeOpacity={0.8}
          disabled={!value.trim()}
          accessibilityRole="button"
          accessibilityLabel={t('common.copyItemA11y', { name: label })}
        >
          <Ionicons name="copy-outline" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
