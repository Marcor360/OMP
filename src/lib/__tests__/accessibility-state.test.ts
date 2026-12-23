import { accessibilityStateProps } from '@/src/lib/accessibility-state';

it('publica el estado para teléfono y para web', () => {
  expect(accessibilityStateProps({ selected: true, disabled: false })).toEqual({
    accessibilityState: { selected: true, disabled: false },
    'aria-pressed': true,
    'aria-disabled': false,
  });
});

it('no publica estados que el control no tiene', () => {
  expect(accessibilityStateProps({ checked: false })).toEqual({
    accessibilityState: { checked: false },
    'aria-checked': false,
  });
});
