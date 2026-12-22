import type { AppTranslationKey } from '@/src/i18n/index';
import { translate } from '@/src/i18n/translate';
import { getPrivilegeLabels, getServiceAssignmentLabel } from '@/src/utils/users/user-labels';

const en = (key: AppTranslationKey, vars?: Record<string, string | number>) => translate('en', key, vars);
const es = (key: AppTranslationKey, vars?: Record<string, string | number>) => translate('es', key, vars);

it('lists only the active privileges in the current language', () => {
  expect(getPrivilegeLabels({ isElder: true, isMinisterialServant: false, isRegularPioneer: true }, en))
    .toEqual(['Elder', 'Regular pioneer']);
  expect(getPrivilegeLabels(undefined, en)).toEqual([]);
});

it('builds service assignment labels from their keys', () => {
  expect(getServiceAssignmentLabel({ position: 'encargado', department: 'limpieza' }, es)).toBe('Encargado de Limpieza');
  expect(getServiceAssignmentLabel({ position: 'encargado', department: 'limpieza' }, en)).toBe('Manager, Cleaning');
  expect(getServiceAssignmentLabel({ position: 'coordinador' }, en)).toBe('Coordinator');
});
