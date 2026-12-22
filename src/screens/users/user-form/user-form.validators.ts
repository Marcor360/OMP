import type { I18nContextType } from '@/src/i18n/index';
import type { UserPrivileges } from '@/src/types/user';
import { hasErrors } from '@/src/utils/validation/validation';
import type { UserFormErrors, UserFormMode } from '@/src/screens/users/user-form/user-form.types';

type Translate = I18nContextType['t'];

const MIN_PASSWORD_LENGTH = 6;

const isBlank = (value: string): boolean => value.trim().length === 0;
const isShortPassword = (value: string): boolean => value.trim().length < MIN_PASSWORD_LENGTH;

export type ValidateUserFormParams = {
  mode: UserFormMode;
  displayName: string;
  firstName: string;
  lastName: string;
  password: string;
  newPassword: string;
  hasGender: boolean;
  privileges: UserPrivileges;
};

export const getPrivilegesError = (privileges: UserPrivileges, t: Translate): string | undefined => {
  if (privileges.isRegularPioneer && privileges.isAuxiliaryPioneer) return t('users.form.error.pioneers');
  if (privileges.isElder && privileges.isMinisterialServant) return t('users.form.error.appointments');
  return undefined;
};

const getInitialPasswordError = (password: string, t: Translate): string | undefined => {
  if (isBlank(password)) return t('users.form.error.password');
  return isShortPassword(password) ? t('users.form.error.passwordLength', { min: MIN_PASSWORD_LENGTH }) : undefined;
};

export const validateUserForm = (params: ValidateUserFormParams, t: Translate): UserFormErrors => {
  const sharedErrors: UserFormErrors = {
    gender: params.hasGender ? undefined : t('users.form.error.gender'),
    assignment: undefined,
    privileges: getPrivilegesError(params.privileges, t),
  };

  return params.mode === 'create'
    ? {
        firstName: isBlank(params.firstName) ? t('users.form.error.firstName') : undefined,
        lastName: isBlank(params.lastName) ? t('users.form.error.lastName') : undefined,
        password: getInitialPasswordError(params.password, t),
        ...sharedErrors,
      }
    : {
        displayName: isBlank(params.displayName) ? t('users.form.error.displayName') : undefined,
        newPassword:
          !isBlank(params.newPassword) && isShortPassword(params.newPassword)
            ? t('users.form.error.newPasswordLength', { min: MIN_PASSWORD_LENGTH })
            : undefined,
        ...sharedErrors,
      };
};

export const hasUserFormErrors = (errors: UserFormErrors): boolean =>
  hasErrors(errors as Record<string, string | undefined>);
