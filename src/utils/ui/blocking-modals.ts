import { useEffect, useSyncExternalStore } from 'react';

// Ventanas que exigen atención (avisos, cobro, inactividad). El recorrido espera
// a que se cierren para no interrumpirlas ni competir por el foco.
let openCount = 0;
const listeners = new Set<() => void>();

const changeCount = (delta: number): void => {
  openCount += delta;
  listeners.forEach((listener) => listener());
};

export function useBlockingModal(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;
    changeCount(1);
    return () => changeCount(-1);
  }, [isOpen]);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const isAnyOpen = (): boolean => openCount > 0;

export const useIsBlockingModalOpen = (): boolean =>
  useSyncExternalStore(subscribe, isAnyOpen, isAnyOpen);
