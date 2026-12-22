import { createPlayIntegrityProvider } from '@/src/lib/firebase/play-integrity-provider.android';

const mockConfigure = jest.fn();
const mockInitialize = jest.fn((..._args: unknown[]) => 'native-instance');
const mockGetToken = jest.fn();

jest.mock('firebase/app-check', () => ({
  CustomProvider: class {
    getToken: () => Promise<unknown>;
    constructor(options: { getToken: () => Promise<unknown> }) { this.getToken = options.getToken; }
  },
}));
jest.mock('@react-native-firebase/app-check', () => ({
  ReactNativeFirebaseAppCheckProvider: class { configure = mockConfigure; },
  initializeAppCheck: (...args: unknown[]) => mockInitialize(...args),
  getToken: (...args: unknown[]) => mockGetToken(...args),
}));

it('exposes the native Play Integrity token as a Firebase JS custom provider', async () => {
  const token = `h.${Buffer.from(JSON.stringify({ exp: 1_800_000_000 })).toString('base64url')}.s`;
  mockGetToken.mockResolvedValue({ token });

  const provider = createPlayIntegrityProvider() as unknown as { getToken: () => Promise<unknown> };

  await expect(provider.getToken()).resolves.toEqual({ token, expireTimeMillis: 1_800_000_000_000 });
  expect(mockConfigure).toHaveBeenCalledWith({ android: { provider: 'playIntegrity' } });
  expect(mockInitialize).toHaveBeenCalledWith(undefined, expect.objectContaining({ isTokenAutoRefreshEnabled: false }));
  expect(mockGetToken).toHaveBeenCalledWith('native-instance', false);
});
