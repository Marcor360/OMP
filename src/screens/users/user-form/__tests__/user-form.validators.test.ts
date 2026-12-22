import type { AppTranslationKey } from '@/src/i18n/index';
import { translate } from '@/src/i18n/translate';
import {
  getPrivilegesError,
  hasUserFormErrors,
  validateUserForm,
} from '../user-form.validators';

const t = (key: AppTranslationKey, vars?: Record<string, string | number>) => translate('es', key, vars);

describe('user-form.validators', () => {
  it('keeps create required-field validation behavior', () => {
    const errors = validateUserForm({
      mode: 'create',
      displayName: '',
      firstName: ' ',
      lastName: '',
      password: '123',
      newPassword: '',
      hasGender: false,
      privileges: {},
    }, t);

    expect(errors).toEqual({
      firstName: 'El primer nombre es requerido',
      lastName: 'El apellido paterno es requerido',
      password: 'La contraseña debe tener al menos 6 caracteres',
      gender: 'El género es requerido.',
      assignment: undefined,
      privileges: undefined,
    });
    expect(hasUserFormErrors(errors)).toBe(true);
  });

  it('keeps edit password and display name validation behavior', () => {
    expect(
      validateUserForm({
        mode: 'edit',
        displayName: '',
        firstName: '',
        lastName: '',
        password: '',
        newPassword: '123',
        hasGender: true,
        privileges: {},
      }, t)
    ).toMatchObject({
      displayName: 'El nombre es requerido',
      newPassword: 'La nueva contraseña debe tener al menos 6 caracteres',
      gender: undefined,
    });
  });

  it('keeps mutually exclusive privilege validation behavior', () => {
    expect(
      getPrivilegesError({
        isRegularPioneer: true,
        isAuxiliaryPioneer: true,
      }, t)
    ).toBe('Un usuario no puede ser Precursor Regular y Auxiliar al mismo tiempo.');

    expect(
      getPrivilegesError({
        isElder: true,
        isMinisterialServant: true,
      }, t)
    ).toBe('Un usuario no puede ser Anciano y Siervo Ministerial al mismo tiempo.');
  });
});
