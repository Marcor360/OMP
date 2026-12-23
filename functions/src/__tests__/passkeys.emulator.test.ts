import { createHash, createSign, generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';

import { adminDb } from '../config/firebaseAdmin.js';
import {
  beginPasskeyLogin,
  beginPasskeyRegistration,
  deletePasskey,
  finishPasskeyLogin,
  finishPasskeyRegistration,
  listPasskeys,
} from '../users/passkeys.js';
import { updateUserPasswordByAdmin } from '../users.js';

const mockUpdateUser = jest.fn().mockResolvedValue({});
jest.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    getUser: async (uid: string) => ({ uid, email: 'demo@example.invalid', displayName: 'Demo' }),
    createCustomToken: async (uid: string) => `token-${uid}`,
    updateUser: (...args: unknown[]) => mockUpdateUser(...args),
  }),
}));

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
const ORIGIN = 'https://app.ompsuite.com';
const FLAGS_USER_VERIFIED = 0x05;
const FLAGS_USER_PRESENT_ONLY = 0x01;
const FLAG_NEW_CREDENTIAL = 0x40;

const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest();
const now = () => Math.floor(Date.now() / 1000);

/** Autenticador de software: firma como lo haría Windows Hello o Touch ID. */
const createAuthenticator = (uid: string) => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const id = randomBytes(16);
  const coseKey = isoCBOR.encode(new Map<number, number | Uint8Array>([
    [1, 2], [3, -7], [-1, 1],
    [-2, new Uint8Array(Buffer.from(x!, 'base64url'))],
    [-3, new Uint8Array(Buffer.from(y!, 'base64url'))],
  ]) as never);
  const clientData = (type: string, challenge: string, origin: string) =>
    Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const authData = (flags: number, counter: number) => {
    const head = Buffer.alloc(5);
    head.writeUInt8(flags, 0);
    head.writeUInt32BE(counter, 1);
    return Buffer.concat([sha256('app.ompsuite.com'), head]);
  };
  const credential = { id: id.toString('base64url'), rawId: id.toString('base64url'), type: 'public-key', clientExtensionResults: {} };

  return {
    register: (challenge: string) => {
      const data = Buffer.concat([
        authData(FLAGS_USER_VERIFIED | FLAG_NEW_CREDENTIAL, 0), Buffer.alloc(16), Buffer.from([0, id.length]), id, coseKey,
      ]);
      const attestation = isoCBOR.encode(new Map<string, unknown>([
        ['fmt', 'none'], ['attStmt', new Map()], ['authData', new Uint8Array(data)],
      ]) as never);
      return {
        ...credential,
        response: {
          clientDataJSON: clientData('webauthn.create', challenge, ORIGIN).toString('base64url'),
          attestationObject: Buffer.from(attestation).toString('base64url'),
          transports: ['internal'],
        },
      };
    },
    sign: (challenge: string, { origin = ORIGIN, flags = FLAGS_USER_VERIFIED, counter = 1, owner = uid } = {}) => {
      const client = clientData('webauthn.get', challenge, origin);
      const data = authData(flags, counter);
      const signature = createSign('SHA256').update(Buffer.concat([data, sha256(client)])).sign(privateKey);
      return {
        ...credential,
        response: {
          clientDataJSON: client.toString('base64url'),
          authenticatorData: data.toString('base64url'),
          signature: signature.toString('base64url'),
          userHandle: Buffer.from(owner).toString('base64url'),
        },
      };
    },
  };
};

type Runnable = { run: (request: never) => unknown };
const call = async <T>(callable: Runnable, data: unknown, uid?: string, authTime = now()): Promise<T> =>
  await callable.run({ data, ...(uid ? { auth: { uid, token: { uid, auth_time: authTime } } } : {}) } as never) as T;

type Begin = { challengeId: string; options: { challenge: string } };

describeEmulator('passkeys', () => {
  let uid: string;
  let authenticator: ReturnType<typeof createAuthenticator>;
  const profile = () => adminDb.collection('users').doc(uid);

  const register = async () => {
    const { challengeId, options } = await call<Begin>(beginPasskeyRegistration, {}, uid);
    return call<{ id: string }>(finishPasskeyRegistration, {
      challengeId, response: authenticator.register(options.challenge), label: 'Chrome en Windows',
    }, uid);
  };
  const login = async (overrides?: Parameters<typeof authenticator.sign>[1]) => {
    const { challengeId, options } = await call<Begin>(beginPasskeyLogin, {});
    return call(finishPasskeyLogin, { challengeId, response: authenticator.sign(options.challenge, overrides) });
  };

  beforeEach(async () => {
    uid = randomUUID();
    authenticator = createAuthenticator(uid);
    await profile().set({ isActive: true, congregationId: 'demo-passkeys', role: 'user' });
  });
  afterEach(() => adminDb.recursiveDelete(profile()));

  it('registers a device, signs in with it and lists it without its key', async () => {
    const { id } = await register();

    await expect(login()).resolves.toEqual({ token: `token-${uid}` });
    await expect(call(listPasskeys, {}, uid)).resolves.toEqual({
      passkeys: [{ id, label: 'Chrome en Windows', createdAt: expect.any(Number), lastUsedAt: expect.any(Number) }],
    });
  }, 30_000);

  it('accepts each challenge only once', async () => {
    await register();
    const { challengeId, options } = await call<Begin>(beginPasskeyLogin, {});
    const attempt = { challengeId, response: authenticator.sign(options.challenge) };

    await call(finishPasskeyLogin, attempt);
    await expect(call(finishPasskeyLogin, attempt)).rejects.toMatchObject({ code: 'failed-precondition' });
  }, 30_000);

  it('sends only defined options, because browsers reject null ones', async () => {
    const { options } = await call<Begin>(beginPasskeyLogin, {});
    expect(Object.values(options)).not.toContain(undefined);
    expect(options).not.toHaveProperty('allowCredentials');
  }, 30_000);

  it('rejects an expired challenge', async () => {
    await register();
    const { challengeId, options } = await call<Begin>(beginPasskeyLogin, {});
    await adminDb.collection('webauthnChallenges').doc(challengeId).update({ expiresAt: new Date(Date.now() - 1000) });

    await expect(call(finishPasskeyLogin, { challengeId, response: authenticator.sign(options.challenge) }))
      .rejects.toMatchObject({ code: 'failed-precondition' });
  }, 30_000);

  it('rejects other sites, unverified users, forged signatures and cloned counters', async () => {
    await register();

    await expect(login({ origin: 'https://ompsuite.com' })).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(login({ flags: FLAGS_USER_PRESENT_ONLY })).rejects.toMatchObject({ code: 'permission-denied' });
    await login({ counter: 5 });
    await expect(login({ counter: 5 })).rejects.toMatchObject({ code: 'permission-denied' });

    const { challengeId, options } = await call<Begin>(beginPasskeyLogin, {});
    const forged = authenticator.sign(options.challenge, { counter: 9 });
    forged.response.signature = createAuthenticator(uid).sign(options.challenge, { counter: 9 }).response.signature;
    await expect(call(finishPasskeyLogin, { challengeId, response: forged })).rejects.toMatchObject({ code: 'permission-denied' });
  }, 30_000);

  it('never signs in as another user', async () => {
    await register();
    const victim = `victim-${uid}`;
    await adminDb.collection('users').doc(victim).set({ isActive: true });
    try {
      await expect(login({ owner: victim })).rejects.toMatchObject({ code: 'not-found' });
      await expect(login({ owner: `x/passkeys/${uid}` })).rejects.toMatchObject({ code: 'invalid-argument' });
    } finally {
      await adminDb.collection('users').doc(victim).delete();
    }
  }, 30_000);

  it('blocks inactive users', async () => {
    await register();
    await profile().update({ isActive: false });

    await expect(login()).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(call(beginPasskeyRegistration, {}, uid)).rejects.toMatchObject({ code: 'permission-denied' });
  }, 30_000);

  it('requires a session with a recently confirmed password to register', async () => {
    await expect(call(beginPasskeyRegistration, {})).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(call(beginPasskeyRegistration, {}, uid, now() - 600)).rejects.toMatchObject({ code: 'failed-precondition' });

    const { challengeId, options } = await call<Begin>(beginPasskeyRegistration, {}, uid);
    const data = { challengeId, response: authenticator.register(options.challenge) };
    await expect(call(finishPasskeyRegistration, data, uid, now() - 600)).rejects.toMatchObject({ code: 'failed-precondition' });
  }, 30_000);

  it('only removes the caller own devices', async () => {
    const { id } = await register();
    const other = randomUUID();
    await adminDb.collection('users').doc(other).set({ isActive: true });
    try {
      await call(deletePasskey, { id }, other);
      await expect(login()).resolves.toBeDefined();
      await call(deletePasskey, { id }, uid);
      await expect(login({ counter: 2 })).rejects.toMatchObject({ code: 'not-found' });
    } finally {
      await adminDb.collection('users').doc(other).delete();
    }
  }, 30_000);

  it('removes every device when an administrator changes the password', async () => {
    await register();
    const admin = randomUUID();
    await Promise.all([
      adminDb.collection('users').doc(admin).set({ isActive: true, role: 'admin', congregationId: 'demo-passkeys' }),
      adminDb.collection('congregations').doc('demo-passkeys').set({ isActive: true, billing: { enabled: false } }),
    ]);
    try {
      await call(updateUserPasswordByAdmin, { uid, newPassword: 'Demo-pass-2026!' }, admin);
      expect(mockUpdateUser).toHaveBeenCalledWith(uid, { password: 'Demo-pass-2026!' });
      await expect(login()).rejects.toMatchObject({ code: 'not-found' });
    } finally {
      await Promise.all([
        adminDb.collection('users').doc(admin).delete(),
        adminDb.collection('congregations').doc('demo-passkeys').delete(),
      ]);
    }
  }, 30_000);
});
