import { act, renderHook } from '@testing-library/react-native';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';

import { isOfflineState, OFFLINE_DELAY_MS, useIsOffline } from '@/src/hooks/use-is-offline';

jest.mock('expo-network', () => ({
  addNetworkStateListener: jest.fn(),
  getNetworkStateAsync: jest.fn(),
}));

const ONLINE: NetworkState = { isConnected: true, isInternetReachable: true };
const OFFLINE: NetworkState = { isConnected: false, isInternetReachable: false };

const remove = jest.fn();
let emit: (state: NetworkState) => void;

const advance = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });
const send = (state: NetworkState) => act(async () => { emit(state); });

beforeEach(() => {
  jest.useFakeTimers();
  remove.mockClear();
  jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
  jest.mocked(addNetworkStateListener).mockImplementation((listener) => {
    emit = listener;
    return { remove };
  });
});

afterEach(() => jest.useRealTimers());

it.each([
  [OFFLINE, true],
  [ONLINE, false],
  [{}, false],
  [{ isConnected: true, isInternetReachable: false }, false],
  [{ isConnected: false, isInternetReachable: true }, false],
])('interpreta %j como sin conexión: %s', (state, expected) => {
  expect(isOfflineState(state)).toBe(expected);
});

it('avisa si la app se abre sin conexión', async () => {
  jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
  const { result } = await renderHook(() => useIsOffline());
  expect(result.current).toBe(false);
  await advance(OFFLINE_DELAY_MS);
  expect(result.current).toBe(true);
});

it('avisa tras la espera, aunque se repita el evento, y se oculta al reconectar', async () => {
  const { result } = await renderHook(() => useIsOffline());
  await send(OFFLINE);
  await advance(OFFLINE_DELAY_MS - 1);
  await send(OFFLINE);
  expect(result.current).toBe(false);
  await advance(1);
  expect(result.current).toBe(true);
  await send(ONLINE);
  expect(result.current).toBe(false);
});

it('ignora un corte breve', async () => {
  const { result } = await renderHook(() => useIsOffline());
  await send(OFFLINE);
  await advance(OFFLINE_DELAY_MS - 1);
  await send(ONLINE);
  await advance(OFFLINE_DELAY_MS);
  expect(result.current).toBe(false);
});

it('no deja que la lectura inicial reemplace un evento más reciente', async () => {
  let resolveInitial: (state: NetworkState) => void = () => undefined;
  jest.mocked(getNetworkStateAsync).mockReturnValue(new Promise((resolve) => { resolveInitial = resolve; }));
  const { result } = await renderHook(() => useIsOffline());
  await send(ONLINE);
  await act(async () => { resolveInitial(OFFLINE); });
  await advance(OFFLINE_DELAY_MS);
  expect(result.current).toBe(false);
});

it('sigue conectado si falla la lectura inicial y retira el listener al desmontar', async () => {
  jest.mocked(getNetworkStateAsync).mockRejectedValue(new Error('unavailable'));
  const { result, unmount } = await renderHook(() => useIsOffline());
  await advance(OFFLINE_DELAY_MS);
  expect(result.current).toBe(false);
  await unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});
