import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Preferencia de movimiento reducido del sistema o del navegador. */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let isActive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((isEnabled) => { if (isActive) setReduceMotion(isEnabled); })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      isActive = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
