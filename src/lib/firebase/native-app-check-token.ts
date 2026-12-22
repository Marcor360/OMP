import type { AppCheckToken } from 'firebase/app-check';

const ATTESTATION_TIMEOUT_MS = 10_000;

type FetchNativeToken = (forceRefresh: boolean) => Promise<{ token: string }>;

/** Lee `exp` del JWT; el puente nativo solo entrega el token. */
export const readTokenExpiration = (token: string): number => {
  const payload = token.split('.')[1];
  if (!payload) throw new Error('App Check token is not a JWT');
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
  const claims: unknown = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
  const exp = typeof claims === 'object' && claims !== null ? (claims as { exp?: unknown }).exp : undefined;
  if (typeof exp !== 'number') throw new Error('App Check token has no expiration');
  return exp * 1000;
};

const withTimeout = async <T>(operation: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('App Check attestation timed out')), ATTESTATION_TIMEOUT_MS);
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Adapta el token nativo al `CustomProvider` del SDK JavaScript.
 *
 * El SDK JS solo vuelve a pedir token cuando el anterior venció o toca renovarlo.
 * Si la caché nativa devuelve el mismo, hay que forzar la renovación: repetirlo
 * dejaría al SDK JS pidiéndolo sin pausa. Un fallo se propaga para que el SDK
 * aplique su espera entre reintentos.
 */
export const createNativeTokenSource = (fetchNativeToken: FetchNativeToken) => {
  let lastDelivered: string | undefined;

  return async (): Promise<AppCheckToken> => {
    let { token } = await withTimeout(fetchNativeToken(false));
    if (token === lastDelivered) ({ token } = await withTimeout(fetchNativeToken(true)));
    const expireTimeMillis = readTokenExpiration(token);
    lastDelivered = token;
    return { token, expireTimeMillis };
  };
};
