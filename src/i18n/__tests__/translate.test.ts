import { setActiveLocale } from '../active-locale';
import { translate, translateActive } from '../translate';

afterEach(() => setActiveLocale('es'));

it('resolves flat and nested keys in the requested language', () => {
  expect(translate('es', 'role.admin')).toBe('Administrador');
  expect(translate('en', 'common.save')).toBe('Save');
});

it('uses the plural form when count is not one', () => {
  expect(translate('es', 'meetings.part.count', { count: 1 })).toBe('1 parte');
  expect(translate('es', 'meetings.part.count', { count: 0 })).toBe('0 partes');
});

it('falls back to English for languages without a translation', () => {
  expect(translate('fr', 'organizationChart.generate')).toBe('Generate chart');
});

it('follows the active language outside the provider', () => {
  setActiveLocale('en');
  expect(translateActive('common.retry')).toBe('Try again');
});
