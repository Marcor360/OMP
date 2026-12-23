import type { AccessibilityState } from 'react-native';

/**
 * Estado accesible para teléfono y web.
 *
 * react-native-web no traduce `accessibilityState`, así que en el navegador un
 * lector de pantalla no anuncia si algo está elegido, abierto o desactivado.
 * `selected` se publica como `aria-pressed` porque se usa en botones; los
 * enlaces y las pestañas necesitan `aria-current` o `aria-selected`.
 */
export function accessibilityStateProps(state: AccessibilityState) {
  const { selected, checked, expanded, disabled, busy } = state;

  return {
    accessibilityState: state,
    ...(selected !== undefined && { 'aria-pressed': selected }),
    ...(checked !== undefined && { 'aria-checked': checked }),
    ...(expanded !== undefined && { 'aria-expanded': expanded }),
    ...(disabled !== undefined && { 'aria-disabled': disabled }),
    ...(busy !== undefined && { 'aria-busy': busy }),
  };
}
