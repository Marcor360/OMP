import { capitalizeFirst } from '@/src/utils/capitalize-first';

it('solo pone mayúscula al inicio', () => {
  expect(capitalizeFirst('jueves, 24 de diciembre de 2026')).toBe('Jueves, 24 de diciembre de 2026');
  expect(capitalizeFirst('')).toBe('');
});
