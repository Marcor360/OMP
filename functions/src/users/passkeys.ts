/**
 * Acceso web con la huella, el rostro o el PIN del equipo (WebAuthn).
 *
 * El dato biométrico nunca sale del equipo: aquí solo se guarda una clave pública.
 * `webauthnChallenges` y `users/{uid}/passkeys` no tienen reglas a propósito:
 * Firestore los niega a todos los clientes y solo se usan desde este archivo.
 */
import { createHash } from 'node:crypto';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import { adminDb } from '../config/firebaseAdmin.js';
import { criticalCallableOptions } from '../shared/callable-security.js';

const WEB_ORIGIN = process.env.FUNCTIONS_EMULATOR === 'true'
  ? 'http://localhost:8081'
  : 'https://app.ompsuite.com';
const RP_ID = new URL(WEB_ORIGIN).hostname;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RECENT_LOGIN_SECONDS = 5 * 60;
const MAX_PASSKEYS = 10;
const MAX_LABEL_LENGTH = 60;

// Las dos funciones de entrada aceptan peticiones sin sesión: el tope acota el costo de un abuso.
const publicCallableOptions = { ...criticalCallableOptions, maxInstances: 5 };

type ChallengeKind = 'login' | 'registration';

const LOGIN_FAILED = 'No se pudo comprobar tu huella.';

const passkeysOf = (uid: string) => adminDb.collection('users').doc(uid).collection('passkeys');
const passkeyRef = (uid: string, credentialId: string) =>
  passkeysOf(uid).doc(createHash('sha256').update(credentialId).digest('hex'));

const requireActiveUser = async (request: CallableRequest): Promise<string> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
  const profile = await adminDb.collection('users').doc(uid).get();
  if (profile.get('isActive') !== true) {
    throw new HttpsError('permission-denied', 'Tu usuario esta inactivo.');
  }
  return uid;
};

/** Dejar una huella da acceso permanente, así que no basta con encontrar una sesión abierta. */
const assertRecentLogin = (request: CallableRequest): void => {
  const authenticatedAt = request.auth?.token.auth_time;
  if (typeof authenticatedAt !== 'number' || Date.now() / 1000 - authenticatedAt > RECENT_LOGIN_SECONDS) {
    throw new HttpsError('failed-precondition', 'Confirma tu contraseña para activar la huella.');
  }
};

/** Los callables convierten `undefined` en `null`, y el navegador rechaza opciones con `null`. */
const withoutUndefined = <T extends object>(options: T): T => JSON.parse(JSON.stringify(options)) as T;

const saveChallenge = async (kind: ChallengeKind, challenge: string, uid: string | null): Promise<string> => {
  const ref = await adminDb.collection('webauthnChallenges').add({
    kind, challenge, uid, expiresAt: Timestamp.fromMillis(Date.now() + CHALLENGE_TTL_MS),
  });
  return ref.id;
};

/** Cada reto sirve una sola vez, aunque la comprobación falle después. */
const consumeChallenge = async (kind: ChallengeKind, challengeId: unknown, uid: string | null): Promise<string> => {
  if (typeof challengeId !== 'string' || !/^\w{20}$/.test(challengeId)) {
    throw new HttpsError('invalid-argument', LOGIN_FAILED);
  }
  const ref = adminDb.collection('webauthnChallenges').doc(challengeId);
  const stored = await adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists) transaction.delete(ref);
    return snapshot.data();
  });
  if (stored?.kind !== kind || stored.uid !== uid || stored.expiresAt.toMillis() < Date.now()) {
    throw new HttpsError('failed-precondition', 'La solicitud de huella venció.');
  }
  return stored.challenge;
};

const rejectInvalidResponse = (error: unknown): never => {
  logger.warn('WebAuthn response rejected', { reason: error instanceof Error ? error.message : 'unknown' });
  throw new HttpsError('permission-denied', LOGIN_FAILED);
};

export const beginPasskeyRegistration = onCall(criticalCallableOptions, async (request) => {
  const uid = await requireActiveUser(request);
  assertRecentLogin(request);

  const [existing, user] = await Promise.all([passkeysOf(uid).get(), getAuth().getUser(uid)]);
  if (existing.size >= MAX_PASSKEYS) {
    throw new HttpsError('resource-exhausted', 'Ya tienes el máximo de equipos con huella.');
  }
  const options = await generateRegistrationOptions({
    rpName: 'OMP Suite',
    rpID: RP_ID,
    userID: new TextEncoder().encode(uid),
    userName: user.email ?? uid,
    userDisplayName: user.displayName ?? user.email ?? '',
    attestationType: 'none',
    excludeCredentials: existing.docs.map((doc) => ({ id: doc.get('credentialId') })),
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      residentKey: 'required',
      userVerification: 'required',
    },
  });
  return { challengeId: await saveChallenge('registration', options.challenge, uid), options: withoutUndefined(options) };
});

export const finishPasskeyRegistration = onCall(criticalCallableOptions, async (request) => {
  const uid = await requireActiveUser(request);
  assertRecentLogin(request);

  const { challengeId, response, label } = request.data ?? {};
  const expectedChallenge = await consumeChallenge('registration', challengeId, uid);
  const { verified, registrationInfo } = await verifyRegistrationResponse({
    response: response as RegistrationResponseJSON,
    expectedChallenge,
    expectedOrigin: WEB_ORIGIN,
    expectedRPID: RP_ID,
    requireUserVerification: true,
  }).catch(rejectInvalidResponse);
  if (!verified) return rejectInvalidResponse(undefined);

  const { credential } = registrationInfo;
  const ref = passkeyRef(uid, credential.id);
  await ref.create({
    credentialId: credential.id,
    publicKey: Buffer.from(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports ?? [],
    label: typeof label === 'string' ? label.trim().slice(0, MAX_LABEL_LENGTH) : '',
    createdAt: FieldValue.serverTimestamp(),
    lastUsedAt: null,
  });
  return { id: ref.id };
});

export const beginPasskeyLogin = onCall(publicCallableOptions, async () => {
  const options = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: 'required' });
  return { challengeId: await saveChallenge('login', options.challenge, null), options: withoutUndefined(options) };
});

export const finishPasskeyLogin = onCall(publicCallableOptions, async (request) => {
  const response = request.data?.response as AuthenticationResponseJSON | undefined;
  const expectedChallenge = await consumeChallenge('login', request.data?.challengeId, null);
  const userHandle = response?.response?.userHandle;
  if (typeof response?.id !== 'string' || typeof userHandle !== 'string') {
    throw new HttpsError('invalid-argument', LOGIN_FAILED);
  }
  const uid = Buffer.from(userHandle, 'base64url').toString('utf8');
  if (!/^[\w-]{1,128}$/.test(uid)) throw new HttpsError('invalid-argument', LOGIN_FAILED);

  const ref = passkeyRef(uid, response.id);
  const [passkey, profile] = await Promise.all([ref.get(), adminDb.collection('users').doc(uid).get()]);
  if (!passkey.exists) throw new HttpsError('not-found', 'La huella ya no está activa en este equipo.');

  const { verified, authenticationInfo } = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: WEB_ORIGIN,
    expectedRPID: RP_ID,
    requireUserVerification: true,
    credential: {
      id: passkey.get('credentialId'),
      publicKey: new Uint8Array(passkey.get('publicKey')),
      counter: passkey.get('counter'),
      transports: passkey.get('transports') as AuthenticatorTransport[],
    },
  }).catch(rejectInvalidResponse);
  if (!verified) return rejectInvalidResponse(undefined);
  if (profile.get('isActive') !== true) {
    throw new HttpsError('permission-denied', 'Tu usuario esta inactivo.');
  }

  // `update` falla si la huella se quitó mientras se comprobaba, y así no se emite el acceso.
  await ref.update({ counter: authenticationInfo.newCounter, lastUsedAt: FieldValue.serverTimestamp() });
  return { token: await getAuth().createCustomToken(uid) };
});

export const listPasskeys = onCall(criticalCallableOptions, async (request) => {
  const uid = await requireActiveUser(request);
  const snapshot = await passkeysOf(uid).orderBy('createdAt', 'desc').get();
  const toMillis = (value: unknown) => value instanceof Timestamp ? value.toMillis() : null;
  return {
    passkeys: snapshot.docs.map((doc) => ({
      id: doc.id,
      label: doc.get('label') as string,
      createdAt: toMillis(doc.get('createdAt')),
      lastUsedAt: toMillis(doc.get('lastUsedAt')),
    })),
  };
});

export const deletePasskey = onCall(criticalCallableOptions, async (request) => {
  const uid = await requireActiveUser(request);
  const id = request.data?.id;
  if (typeof id !== 'string' || !/^[\da-f]{64}$/.test(id)) {
    throw new HttpsError('invalid-argument', 'La huella ya no está activa en este equipo.');
  }
  await passkeysOf(uid).doc(id).delete();
  return { ok: true };
});

/** Tras un cambio de contraseña o una baja, ninguna huella anterior debe seguir dando acceso. */
export const deleteAllPasskeys = (uid: string): Promise<void> => adminDb.recursiveDelete(passkeysOf(uid));
