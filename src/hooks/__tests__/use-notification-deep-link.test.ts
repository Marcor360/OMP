import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, create } from 'react-test-renderer';

import { useNotificationDeepLink } from '@/src/hooks/use-notification-deep-link';

const mockPush = jest.fn();
const session = { congregationId: 'cong-1', isSessionValid: true, loadingProfile: false };
let mockUser = session;
let mockLastResponse: unknown = null;
let mockEmitResponse: ((response: unknown) => void) | undefined;

jest.mock('expo-router', () => {
  const router = { push: (href: string) => mockPush(href) };
  return { useRouter: () => router };
});
jest.mock('@/src/utils/runtime', () => ({ canUseRemotePushNotifications: true }));
jest.mock('@/src/context/app-lock-context', () => ({ useAppLock: () => ({ isAppLocked: false }) }));
jest.mock('@/src/context/user-context', () => ({
  useUser: () => mockUser,
}));
jest.mock('@/src/services/notifications/expo-notifications-module', () => ({
  loadExpoNotifications: async () => ({
    addNotificationResponseReceivedListener: (listener: (response: unknown) => void) => {
      mockEmitResponse = listener;
      return { remove: jest.fn() };
    },
    getLastNotificationResponse: () => mockLastResponse,
    clearLastNotificationResponse: () => { mockLastResponse = null; },
  }),
}));

const URL = '/(protected)/events/event-1';
const response = {
  notification: {
    request: {
      identifier: 'request-1',
      content: { data: { url: URL, notificationId: 'n-1', congregationId: 'cong-1' } },
    },
  },
};

type ReactTestRenderer = ReturnType<typeof create>;

const Harness = () => {
  useNotificationDeepLink();
  return null;
};

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 5));
const mount = async (): Promise<ReactTestRenderer> => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(Harness));
    await flush();
  });
  return renderer;
};
const unmount = (renderer: ReactTestRenderer) => act(() => renderer.unmount());

describe('useNotificationDeepLink', () => {
  const originalState = AppState.currentState;
  let emitAppState: ((state: AppStateStatus) => void) | undefined;

  beforeEach(() => {
    mockPush.mockClear();
    mockLastResponse = null;
    mockUser = session;
    AppState.currentState = 'active';
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      emitAppState = (state) => {
        AppState.currentState = state;
        listener(state);
      };
      return { remove: jest.fn() } as never;
    });
  });

  afterEach(() => {
    AppState.currentState = originalState;
    jest.restoreAllMocks();
  });

  it('opens a tapped notification once, even after unlocking remounts the hook', async () => {
    mockLastResponse = response;
    unmount(await mount());
    unmount(await mount());

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(URL);
  });

  it('waits for the foreground before opening a notification', async () => {
    const renderer = await mount();
    AppState.currentState = 'background';
    mockLastResponse = response;
    act(() => mockEmitResponse?.(response));
    expect(mockPush).not.toHaveBeenCalled();

    await act(async () => {
      emitAppState?.('active');
      await flush();
    });
    expect(mockPush).toHaveBeenCalledTimes(1);
    unmount(renderer);
  });

  it('keeps the destination when the app locks on return', async () => {
    const renderer = await mount();
    AppState.currentState = 'background';
    mockLastResponse = response;
    act(() => mockEmitResponse?.(response));
    act(() => {
      emitAppState?.('active');
      renderer.unmount();
    });
    expect(mockPush).not.toHaveBeenCalled();

    unmount(await mount());
    expect(mockPush).toHaveBeenCalledWith(URL);
  });

  it('opens the home screen when the notification belongs to another congregation', async () => {
    mockUser = { ...session, congregationId: 'cong-2' };
    mockLastResponse = response;
    unmount(await mount());
    expect(mockPush).toHaveBeenCalledWith('/(protected)/(tabs)/');
  });

  it('opens nothing while the account has no valid session', async () => {
    mockUser = { ...session, isSessionValid: false };
    mockLastResponse = response;
    unmount(await mount());
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('ignores addresses outside the app', async () => {
    mockLastResponse = {
      notification: { request: { identifier: 'r', content: { data: { url: 'https://example.invalid/x' } } } },
    };
    unmount(await mount());
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls[0][0]).toMatch(/^\/\(protected\)/);
  });
});
