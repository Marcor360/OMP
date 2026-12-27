import { meetingParts, requiresElderOrServant } from '@/functions/src/shared/meeting-parts';
import { isElderOrServant } from '@/functions/src/shared/privileges';
import { participationRoles, presidesAt } from '@/functions/src/shared/participation';
import { useI18n } from '@/src/i18n';
import { View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import type { UserFormActions, UserFormState } from '@/src/screens/users/user-form/user-form.types';
import { chairmanMeetingTypes, toggleChairman } from '@/src/screens/users/user-form/chairman-participation';
import { MonthlyLimitPicker } from '@/src/screens/users/user-form/components/monthly-limit-picker';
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
  const isAppointed = isElderOrServant(state.privileges);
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
        <Field label={t('hospitality.participation')} tourTarget="userForm.participation">
          <View style={styles.departmentRow}>
            {chairmanMeetingTypes.map((meetingType) => (
              <ToggleChip
                key={meetingType}
                label={t(`hospitality.chairmanAt.${meetingType}`)}
                selected={presidesAt(profile, meetingType)}
                disabled={state.saving}
                onPress={() => actions.setParticipation(toggleChairman(profile, meetingType))}
              />
            ))}
            {participationRoles.filter((role) => role !== 'chairman').map(role => (
              <ToggleChip disabled={state.saving} key={role} label={t(`hospitality.participationRoles.${role}`)}
                selected={profile.roles.includes(role)}
                onPress={() => actions.setParticipation({ ...profile, roles: profile.roles.includes(role)
                  ? profile.roles.filter(entry => entry !== role) : [...profile.roles, role] })} />
            ))}
          </View>
          <ToggleChip label={t(profile.exhausted ? 'hospitality.usedOnce' : 'hospitality.once')} selected={Boolean(profile.once)} disabled={state.saving}
            onPress={() => actions.setParticipation({ ...profile, once: profile.exhausted || !profile.once, exhausted: false })} />
          <MonthlyLimitPicker label={t('hospitality.monthlyLimit')} value={profile.monthlyLimit} disabled={state.saving}
            onChange={(monthlyLimit) => actions.setParticipation({ ...profile, monthlyLimit })} />
          <MonthlyLimitPicker label={t('hospitality.talksMonthlyLimit')} value={state.monthlyLimits.outgoingTalks} disabled={state.saving}
            onChange={(limit) => actions.setMonthlyLimit('outgoingTalks', limit)} />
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
                disabled={state.saving
                  || (requiresElderOrServant(part) && !isAppointed && !state.meetingParts.includes(part))}
                onPress={() => actions.toggleMeetingPart(part)}
              />
            ))}
          </View>
          <MonthlyLimitPicker label={t('assignments.parts.monthlyLimit')} value={state.monthlyLimits.meetingParts} disabled={state.saving}
            onChange={(limit) => actions.setMonthlyLimit('meetingParts', limit)} />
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
