import { meetingParts } from '@/functions/src/shared/meeting-parts';
import { participationRoles } from '@/functions/src/shared/participation';
import { useI18n } from '@/src/i18n';
import { View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import type { UserFormActions, UserFormState } from '@/src/screens/users/user-form/user-form.types';
import { Field, ToggleChip } from '@/src/screens/users/user-form/components/form-controls';
import { createUserFormStyles } from '@/src/screens/users/user-form/components/user-form.styles';
import { useAppColors } from '@/src/styles';
import { PRIVILEGE_LABEL_KEYS } from '@/src/utils/users/user-labels';

export function PrivilegesSection({
  state,
  actions,
}: {
  state: UserFormState;
  actions: UserFormActions;
}) {
  const { t } = useI18n();
  const profile = state.participation ?? { roles: [], monthlyLimit: 2 };
  const colors = useAppColors();
  const styles = createUserFormStyles(colors);

  return (
    <Field label={t('users.form.privileges')} error={state.errors.privileges}>
      <ThemedText style={styles.hintText}>
        {t('users.form.privilegesHint')}
      </ThemedText>
      <View style={styles.departmentRow}>
        <ToggleChip
          label={t(PRIVILEGE_LABEL_KEYS.isElder)}
          selected={Boolean(state.privileges.isElder)}
          disabled={!state.isAdmin || state.requiresAdminElder}
          onPress={() => actions.togglePrivilege('isElder')}
        />
        <ToggleChip
          label={t(PRIVILEGE_LABEL_KEYS.isMinisterialServant)}
          selected={Boolean(state.privileges.isMinisterialServant)}
          disabled={!state.isAdmin || state.requiresAdminElder}
          onPress={() => actions.togglePrivilege('isMinisterialServant')}
        />
        <ToggleChip
          label={t(PRIVILEGE_LABEL_KEYS.isRegularPioneer)}
          selected={Boolean(state.privileges.isRegularPioneer)}
          disabled={!state.isAdmin}
          onPress={() => actions.togglePrivilege('isRegularPioneer')}
        />
        <ToggleChip
          label={t(PRIVILEGE_LABEL_KEYS.isAuxiliaryPioneer)}
          selected={Boolean(state.privileges.isAuxiliaryPioneer)}
          disabled={!state.isAdmin}
          onPress={() => actions.togglePrivilege('isAuxiliaryPioneer')}
        />
      </View>
      {state.isAdmin && (
        <Field label={t('hospitality.participation')}>
          <View style={styles.departmentRow}>
            {participationRoles.map(role => (
              <ToggleChip disabled={state.saving} key={role} label={t(`hospitality.participationRoles.${role}`)}
                selected={profile.roles.includes(role)}
                onPress={() => actions.setParticipation({ ...profile, roles: profile.roles.includes(role)
                  ? profile.roles.filter(entry => entry !== role) : [...profile.roles, role] })} />
            ))}
          </View>
          <ToggleChip label={t(profile.exhausted ? 'hospitality.usedOnce' : 'hospitality.once')} selected={Boolean(profile.once)} disabled={state.saving}
            onPress={() => actions.setParticipation({ ...profile, once: profile.exhausted || !profile.once, exhausted: false })} />
          <ThemedText>{t('hospitality.monthlyLimit')}</ThemedText>
          <View style={styles.departmentRow}>
            {[1, 2, 4, 8, 31].map(limit => (
              <ToggleChip disabled={state.saving} key={limit} label={limit === 1 ? t('hospitality.frequencyOccasional') : limit === 4 ? t('hospitality.frequencyOften') : limit === 31 ? t('hospitality.frequencyAlways') : String(limit)} selected={profile.monthlyLimit === limit}
                onPress={() => actions.setParticipation({ ...profile, monthlyLimit: limit })} />
            ))}
          </View>
        </Field>
      )}
      {state.isAdmin ? (
        <Field label={t('assignments.parts.profileLabel')}>
          <ThemedText style={styles.hintText}>{t('assignments.parts.profileHint')}</ThemedText>
          <View style={styles.departmentRow}>
            {meetingParts.map((part) => (
              <ToggleChip
                key={part}
                label={t(`assignments.parts.names.${part}`)}
                selected={state.meetingParts.includes(part)}
                disabled={state.saving}
                onPress={() => actions.toggleMeetingPart(part)}
              />
            ))}
          </View>
        </Field>
      ) : null}
      {state.requiresAdminElder ? (
        <ThemedText style={styles.hintText}>
          {t('users.form.elderRequired')}
        </ThemedText>
      ) : null}
    </Field>
  );
}
