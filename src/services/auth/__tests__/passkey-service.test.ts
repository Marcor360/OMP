import { Platform } from 'react-native';

import {
  deletePasskey,
  getDevicePasskeyId,
  isPasskeyCanceled,
  isPasskeySupported,
  registerPasskey,
  requestPasskeyToken,
} from '@/src/services/auth/passkey-service';

const mockResponses: Record<string, jest.Mock> = {};
const mockReauthenticate = jest.fn();
const mockStorage = new Map<string, string>();

jest.mock('@/src/lib/firebase/app', () => ({
  auth: { currentUser: { email: 'demo@example.invalid' } }, functions: {},
}));
jest.mock('firebase/functions', () => ({
  httpsCallable: (_functions: unknown, name: string) => async (data: unknown) => ({ data: await mockResponses[name](data) }),
}));
jest.mock('firebase/auth', () => ({
  EmailAuthProvider: { credential: (email: string, password: string) => ({ email, password }) },
  reauthenticateWithCredential: (...args: unknown[]) => mockReauthenticate(...args),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => { mockStorage.set(key, value); },
  removeItem: async (key: string) => { mockStorage.delete(key); },
}));

const originalOS = Platform.OS;
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const credential = { toJSON: () => ({ id: 'credential' }) };
const credentials = { create: jest.fn(async () => credential), get: jest.fn(async () => credential) };

beforeEach(() => {
  jest.clearAllMocks();
  mockStorage.clear();
  mockReauthenticate.mockResolvedValue(undefined);
  Platform.OS = 'web';
  Object.assign(globalThis, {
    PublicKeyCredential: {
      parseRequestOptionsFromJSON: (options: unknown) => options,
      parseCreationOptionsFromJSON: (options: unknown) => options,
      isUserVerifyingPlatformAuthenticatorAvailable: async () => true,
    },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { credentials, userAgent: 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/140.0 Safari/537.36 Edg/140.0' },
  });
  mockResponses.beginPasskeyRegistration = jest.fn(() => ({ challengeId: 'reg', options: {} }));
  mockResponses.finishPasskeyRegistration = jest.fn(() => ({ id: 'device-1' }));
  mockResponses.beginPasskeyLogin = jest.fn(() => ({ challengeId: 'log', options: {} }));
  mockResponses.finishPasskeyLogin = jest.fn(() => ({ token: 'custom-token' }));
  mockResponses.deletePasskey = jest.fn(() => ({ ok: true }));
});

afterAll(() => {
  Platform.OS = originalOS;
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
});

it('is only offered on web browsers with a platform authenticator', async () => {
  await expect(isPasskeySupported()).resolves.toBe(true);
  Platform.OS = 'android';
  await expect(isPasskeySupported()).resolves.toBe(false);
});

it('confirms the password before registering and remembers this device', async () => {
  await registerPasskey('secret');

  expect(mockReauthenticate).toHaveBeenCalledWith(expect.anything(), { email: 'demo@example.invalid', password: 'secret' });
  expect(mockResponses.finishPasskeyRegistration).toHaveBeenCalledWith({
    challengeId: 'reg', response: { id: 'credential' }, label: 'Windows, Edge',
  });
  await expect(getDevicePasskeyId()).resolves.toBe('device-1');
});

it('does not ask for the fingerprint when the password is wrong', async () => {
  mockReauthenticate.mockRejectedValue(new Error('auth/invalid-credential'));

  await expect(registerPasskey('bad')).rejects.toThrow();
  expect(credentials.create).not.toHaveBeenCalled();
});

it('returns the sign-in token', async () => {
  await expect(requestPasskeyToken()).resolves.toBe('custom-token');
});

it('forgets this device only when the server no longer accepts its fingerprint', async () => {
  await registerPasskey('secret');

  mockResponses.finishPasskeyLogin.mockRejectedValue(new Error('No se pudo comprobar tu huella.'));
  await expect(requestPasskeyToken()).rejects.toThrow();
  await expect(getDevicePasskeyId()).resolves.toBe('device-1');

  mockResponses.finishPasskeyLogin.mockRejectedValue(new Error('La huella ya no está activa en este equipo.'));
  await expect(requestPasskeyToken()).rejects.toThrow();
  await expect(getDevicePasskeyId()).resolves.toBeNull();
});

it('keeps this device when another one is removed', async () => {
  await registerPasskey('secret');
  await deletePasskey('device-2');
  await expect(getDevicePasskeyId()).resolves.toBe('device-1');
  await deletePasskey('device-1');
  await expect(getDevicePasskeyId()).resolves.toBeNull();
});

it('recognizes a dismissed system prompt', () => {
  expect(isPasskeyCanceled(Object.assign(new Error(), { name: 'NotAllowedError' }))).toBe(true);
  expect(isPasskeyCanceled(new Error('other'))).toBe(false);
});
