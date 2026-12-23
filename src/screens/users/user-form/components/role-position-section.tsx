import { TextInput, TouchableOpacity, View } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { useAppColors } from '@/src/styles';
import type { UserFormActions, UserFormState } from '@/src/screens/users/user-form/user-form.types';
import { Field } from '@/src/screens/users/user-form/components/form-controls';
import { createUserFormStyles } from '@/src/screens/users/user-form/components/user-form.styles';
import type { UserGender, UserRole } from '@/src/types/user';

const genderOptions: UserGender[] = ['masculino', 'femenino'];
const roles: UserRole[] = ['admin', 'supervisor', 'user'];

export function RolePositionSection({
  state,
  actions,
}: {
  state: UserFormState;
  actions: UserFormActions;
}) {
  const colors = useAppColors();
  const styles = createUserFormStyles(colors);
  const { t } = useI18n();

  return (
    <>
      <Field label={t('users.form.role')} tourTarget="userForm.role">
        <View style={styles.roleRow}>
          {roles.map((item) => {
            const disabledByRequiredAssignment = state.requiresAdminElder && item !== 'admin';
            const disabled = !state.isAdmin || disabledByRequiredAssignment;

            return (
              <TouchableOpacity
                key={item}
                style={[
                  styles.roleChip,
                  state.role === item && styles.roleChipActive,
                  disabledByRequiredAssignment && styles.departmentChipDisabled,
                ]}
                onPress={() => {
                  if (disabled) return;
                  actions.setRole(item);
                }}
                activeOpacity={0.8}
                disabled={disabled}
                accessibilityRole="button"
                {...accessibilityStateProps({ selected: state.role === item })}
              >
                <ThemedText
                  style={[
                    styles.roleChipText,
                    state.role === item && styles.roleChipTextActive,
                    disabledByRequiredAssignment && styles.departmentChipTextDisabled,
                  ]}
                >
                  {t(`role.${item}`)}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </View>
        {state.requiresAdminElder ? (
          <ThemedText style={styles.hintText}>
            {t('users.form.roleRequired')}
          </ThemedText>
        ) : null}
      </Field>

      <Field label={t('users.form.gender')} error={state.errors.gender}>
        <View style={styles.roleRow}>
          {genderOptions.map((item) => (
            <TouchableOpacity
              key={item}
              style={[styles.roleChip, state.gender === item && styles.roleChipActive]}
              onPress={() => actions.setGender(item)}
              activeOpacity={0.8}
              disabled={!state.canEdit}
              accessibilityRole="button"
              {...accessibilityStateProps({ selected: state.gender === item })}
            >
              <ThemedText style={[styles.roleChipText, state.gender === item && styles.roleChipTextActive]}>
                {t(item === 'masculino' ? 'users.gender.male' : 'users.gender.female')}
              </ThemedText>
            </TouchableOpacity>
          ))}
        </View>
      </Field>

      <Field label={t('users.form.phone')}>
        <TextInput
          style={styles.input}
          value={state.phone}
          onChangeText={actions.setPhone}
          placeholder={t('users.form.phonePlaceholder')}
          placeholderTextColor={colors.textDisabled}
          keyboardType="phone-pad"
          editable={state.canEdit}
          accessibilityLabel={t('users.form.phone')}
        />
      </Field>
    </>
  );
}
