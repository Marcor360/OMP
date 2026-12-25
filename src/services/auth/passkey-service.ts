/**
 * Acceso web con la huella, el rostro o el PIN del equipo (Windows Hello, Touch ID).
 *
 * Android e iOS no lo usan: allí la sesión se conserva y la huella la desbloquea
 * (ver biometric-service.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { Platform } from 'react-native';

import { auth, functions } from '@/src/lib/firebase/app';
import { matchErrorMessage } from '@/src/utils/errors/error-text';

export interface Passkey {
  id: string;
  label: string;
  createdAt: number | null;
  lastUsedAt: number | null;
}

type Challenge<Options> = { challengeId: string; options: Options };

/** Huella activada en este navegador. Solo decide qué muestra el login; no da acceso. */
const DEVICE_KEY = '@omp/passkey-device';

const call = async <Response>(name: string, data: object = {}): Promise<Response> =>
  (await httpsCallable<object, Response>(functions, name)(data)).data;

export const isPasskeySupported = async (): Promise<boolean> => {
  if (Platform.OS !== 'web' || typeof PublicKeyCredential === 'undefined') return false;
  if (typeof PublicKeyCredential.parseRequestOptionsFromJSON !== 'function') return false;
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
};

export const getDevicePasskeyId = (): Promise<string | null> => AsyncStorage.getItem(DEVICE_KEY);

/** La persona cerró la ventana del sistema o dejó pasar el tiempo. */
export const isPasskeyCanceled = (error: unknown): boolean =>
  error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError');

/** El navegador no llegó a la función: aún no está publicada o no hay conexión. El SDK lo indica con estado 0. */
export const isPasskeyServiceUnreachable = (error: unknown): boolean =>
  error instanceof Error && error.message.endsWith('[0]');

const describeDevice = (): string => {
  const { userAgent } = navigator;
  const find = (names: Record<string, RegExp>) =>
    Object.keys(names).find((name) => names[name].test(userAgent));
  const browser = find({ Edge: /Edg\//, Opera: /OPR\//, Chrome: /Chrome\//, Firefox: /Firefox\//, Safari: /Safari\// });
  const system = find({ Windows: /Windows/, Android: /Android/, iPhone: /iPhone/, iPad: /iPad/, Mac: /Macintosh/, Linux: /Linux/ });
  return [system, browser].filter(Boolean).join(', ');
};

/** Pide la huella y devuelve el token con el que Firebase abre la sesión. */
export const requestPasskeyToken = async (): Promise<string> => {
  const { challengeId, options } =
    await call<Challenge<PublicKeyCredentialRequestOptionsJSON>>('beginPasskeyLogin');
  const credential = await navigator.credentials.get({
    publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options),
  }) as PublicKeyCredential;

  try {
    const { token } = await call<{ token: string }>('finishPasskeyLogin', { challengeId, response: credential.toJSON() });
    return token;
  } catch (error) {
    if (matchErrorMessage((error as Error).message)?.code === 'AUT-007') await AsyncStorage.removeItem(DEVICE_KEY);
    throw error;
  }
};

/** Activa la huella en este equipo tras confirmar la contraseña. */
export const registerPasskey = async (password: string): Promise<void> => {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Debes iniciar sesion.');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));

  const { challengeId, options } =
    await call<Challenge<PublicKeyCredentialCreationOptionsJSON>>('beginPasskeyRegistration');
  const credential = await navigator.credentials.create({
    publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options),
  }) as PublicKeyCredential;
  const { id } = await call<{ id: string }>('finishPasskeyRegistration', {
    challengeId, response: credential.toJSON(), label: describeDevice(),
  });
  await AsyncStorage.setItem(DEVICE_KEY, id);
};

export const listPasskeys = async (): Promise<Passkey[]> =>
  (await call<{ passkeys: Passkey[] }>('listPasskeys')).passkeys;

export const deletePasskey = async (id: string): Promise<void> => {
  await call('deletePasskey', { id });
  if (await getDevicePasskeyId() === id) await AsyncStorage.removeItem(DEVICE_KEY);
};
