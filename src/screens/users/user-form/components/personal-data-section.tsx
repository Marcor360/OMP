import Ionicons from '@expo/vector-icons/Ionicons';
import { TextInput, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { useAppColors } from '@/src/styles';
import type { UserFormActions, UserFormState } from '@/src/screens/users/user-form/user-form.types';
import { Field, PasswordInput } from '@/src/screens/users/user-form/components/form-controls';
import { createUserFormStyles } from '@/src/screens/users/user-form/components/user-form.styles';

export function PersonalDataSection({
  mode,
  state,
  actions,
}: {
  mode: 'create' | 'edit';
  state: UserFormState;
  actions: UserFormActions;
}) {
  const colors = useAppColors();
  const styles = createUserFormStyles(colors);
  const { t } = useI18n();
  const { errors, canEdit } = state;

  if (mode === 'create') {
    return (
      <>
        <Field label={t('users.form.firstName')} error={errors.firstName}>
          <TextInput
            style={[styles.input, errors.firstName && styles.inputError]}
            value={state.firstName}
            onChangeText={actions.setFirstName}
            placeholder={t('users.form.firstNamePlaceholder')}
            placeholderTextColor={colors.textDisabled}
            editable={canEdit}
            accessibilityLabel={t('users.form.firstName')}
          />
        </Field>

        <Field label={t('users.form.middleName')}>
          <TextInput
            style={styles.input}
            value={state.middleName}
            onChangeText={actions.setMiddleName}
            placeholder={t('users.form.middleNamePlaceholder')}
            placeholderTextColor={colors.textDisabled}
            editable={canEdit}
            accessibilityLabel={t('users.form.middleName')}
          />
        </Field>

        <Field label={t('users.form.lastName')} error={errors.lastName}>
          <TextInput
            style={[styles.input, errors.lastName && styles.inputError]}
            value={state.lastName}
            onChangeText={actions.setLastName}
            placeholder={t('users.form.lastNamePlaceholder')}
            placeholderTextColor={colors.textDisabled}
            editable={canEdit}
            accessibilityLabel={t('users.form.lastName')}
          />
        </Field>

        <Field label={t('users.form.secondLastName')}>
          <TextInput
            style={styles.input}
            value={state.secondLastName}
            onChangeText={actions.setSecondLastName}
            placeholder={t('users.form.secondLastNamePlaceholder')}
            placeholderTextColor={colors.textDisabled}
            editable={canEdit}
            accessibilityLabel={t('users.form.secondLastName')}
          />
        </Field>

        <Field label={t('users.form.initialPassword')} error={errors.password}>
          <PasswordInput
            label={t('users.form.copy.password')}
            value={state.password}
            onChangeText={actions.setPassword}
            placeholder={t('users.form.passwordHint')}
            visible={state.showPassword}
            onToggleVisibility={actions.togglePasswordVisibility}
            onCopy={() => void actions.handleCopyValue(t('users.form.copy.password'), state.password)}
            hasError={Boolean(errors.password)}
            editable={canEdit}
          />
        </Field>

        <Field label={t('users.form.generatedEmail')}>
          <View style={styles.copyInputWrap}>
            <TextInput
              style={styles.copyInput}
              value={state.generatedEmailPreview}
              editable={false}
              accessibilityLabel={t('users.form.generatedEmail')}
            />
            <TouchableOpacity
              style={styles.copyButton}
              onPress={() => void actions.handleCopyValue(t('users.form.copy.email'), state.generatedEmailPreview)}
              activeOpacity={0.8}
              disabled={!state.generatedEmailPreview.trim()}
              accessibilityRole="button"
              accessibilityLabel={t('common.copyItemA11y', { name: t('users.form.copy.email') })}
            >
              <Ionicons name="copy-outline" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          <ThemedText style={styles.hintText}>
            {t('users.form.generatedEmailHint')}
          </ThemedText>
        </Field>
      </>
    );
  }

  return (
    <>
      <Field label={t('users.form.fullName')} error={errors.displayName}>
        <TextInput
          style={[styles.input, errors.displayName && styles.inputError]}
          value={state.displayName}
          onChangeText={actions.setDisplayName}
          placeholder={t('users.form.fullNamePlaceholder')}
          placeholderTextColor={colors.textDisabled}
          editable={canEdit}
          accessibilityLabel={t('users.form.fullName')}
        />
      </Field>

      {state.isAdmin ? <Field label={t('users.form.copy.newPassword')} error={errors.newPassword}>
        <PasswordInput
          label={t('users.form.copy.newPassword')}
          value={state.newPassword}
          onChangeText={actions.setNewPassword}
          placeholder={t('users.form.newPasswordHint')}
          visible={state.showNewPassword}
          onToggleVisibility={actions.toggleNewPasswordVisibility}
          onCopy={() => void actions.handleCopyValue(t('users.form.copy.newPassword'), state.newPassword)}
          hasError={Boolean(errors.newPassword)}
          editable
        />
      </Field> : null}
    </>
  );
}
