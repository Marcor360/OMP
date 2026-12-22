import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useEffect, useState } from 'react';

/** Al pasar de Wi-Fi a datos hay un corte breve que no debe mostrarse. */
export const OFFLINE_DELAY_MS = 2_000;

/** Un estado desconocido cuenta como conectado para no avisar sin motivo. */
export const isOfflineState = ({ isConnected, isInternetReachable }: NetworkState): boolean =>
  isConnected === false && isInternetReachable !== true;

export function useIsOffline(): boolean {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const update = (state: NetworkState) => {
      if (!isOfflineState(state)) {
        clearTimeout(timer);
        timer = undefined;
        setIsOffline(false);
        return;
      }
      timer ??= setTimeout(() => setIsOffline(true), OFFLINE_DELAY_MS);
    };

    const subscription = addNetworkStateListener((state) => {
      receivedEvent = true;
      update(state);
    });

    // La lectura inicial puede llegar después de un evento más reciente.
    getNetworkStateAsync()
      .then((state) => {
        if (active && !receivedEvent) update(state);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return isOffline;
}
