import React from 'react';
import {
  ActivityIndicator,
  TouchableOpacity,
  View,
} from 'react-native';

import { TourScrollView } from '@/src/features/guided-tour/components/TourScrollView';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useAppColors } from '@/src/styles';
import { PersonalDataSection } from '@/src/screens/users/user-form/components/personal-data-section';
import { PermissionsSection } from '@/src/screens/users/user-form/components/permissions-section';
import { PrivilegesSection } from '@/src/screens/users/user-form/components/privileges-section';
import { RolePositionSection } from '@/src/screens/users/user-form/components/role-position-section';
import { ServiceAssignmentsSection } from '@/src/screens/users/user-form/components/service-assignments-section';
import { createUserFormStyles } from '@/src/screens/users/user-form/components/user-form.styles';
import { useUserForm } from '@/src/screens/users/user-form/use-user-form';
import { useI18n } from '@/src/i18n/index';

export function UserFormScreen() {
  const colors = useAppColors();
  const column = useContentColumn('form');
  const styles = createUserFormStyles(colors);
  const { t } = useI18n();
  const { mode, state, actions } = useUserForm();

  const title = t(mode === 'create' ? 'forms.user.createTitle' : 'forms.user.editTitle');

  if (state.loading || state.loadingProfile) return <LoadingState />;
  if (!state.canEdit) return <ErrorScreen denied title={title} message={t('users.form.noPermission')} />;

  return (
    <ScreenContainer scrollable={false} padded={false} width="form">
      <PageHeader
        title={title}
        showBack
      />
      <TourScrollView
        contentContainerStyle={[styles.form, column]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {mode === 'create' && state.planUsage ? (
          <View style={styles.planNotice}>
            <ThemedText style={styles.planTitle}>{state.planUsage.planLabel}</ThemedText>
            <ThemedText style={styles.hintText}>
              {t('users.form.planUsage', {
                active: state.planUsage.activeUsersCount,
                limit: state.planUsage.activeUsersLimit,
                available: state.planUsage.remainingActiveUsers,
              })}
            </ThemedText>
          </View>
        ) : null}

        <PersonalDataSection mode={mode} state={state} actions={actions} />
        <RolePositionSection state={state} actions={actions} />
        {/* El servidor solo acepta estos datos de un administrador. */}
        {state.isAdmin ? (
          <>
            <ServiceAssignmentsSection state={state} actions={actions} />
            <PermissionsSection state={state} actions={actions} />
            <PrivilegesSection state={state} actions={actions} />
          </>
        ) : null}

        <TouchableOpacity
          style={[styles.saveButton, (state.saving || !state.canEdit) && styles.saveButtonDisabled]}
          onPress={actions.handleSave}
          disabled={state.saving || !state.canEdit}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          {state.saving ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <ThemedText style={styles.saveButtonText}>
              {mode === 'create' ? t('forms.user.createAction') : t('forms.saveChanges')}
            </ThemedText>
          )}
        </TouchableOpacity>
      </TourScrollView>
    </ScreenContainer>
  );
}
