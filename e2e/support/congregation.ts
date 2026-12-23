import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, type DocumentData, type Firestore } from 'firebase/firestore';
import { randomUUID } from 'node:crypto';

import { authOrigin, functionsOrigin } from './emulator-guard';
import { buildUserDocument, PROFILES, type MemberProfile, type ProfileName } from './profiles';

export const E2E_PASSWORD = 'E2e-pass-2026!';

export type Credentials = { uid: string; email: string; password: string; congregationId: string };
export type Member = Credentials & { displayName: string };
export type Members<Name extends string> = { congregationId: string; members: Record<Name, Member> };

const identityToolkit = async <Result>(method: string, body: object): Promise<Result> => {
  const response = await fetch(`${authOrigin}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=fake-api-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Auth emulator ${method} failed (${response.status}): ${await response.text()}`);
  return await response.json() as Result;
};

export const createAccount = async (email: string): Promise<string> =>
  (await identityToolkit<{ localId: string }>('signUp', { email, password: E2E_PASSWORD, returnSecureToken: true })).localId;

const signInForToken = async ({ email, password }: Credentials): Promise<string> =>
  (await identityToolkit<{ idToken: string }>('signInWithPassword', { email, password, returnSecureToken: true })).idToken;

/** Prepara o verifica datos sin pasar por las reglas. Nunca para la operación bajo prueba. */
export const asServer = async <Result>(
  environment: RulesTestEnvironment, run: (database: Firestore) => Promise<Result>,
): Promise<Result> => {
  let result: Result | undefined;
  await environment.withSecurityRulesDisabled(async (context) => {
    result = await run(context.firestore() as unknown as Firestore);
  });
  return result as Result;
};

/** Firestore con la identidad del miembro: las reglas reales deciden. */
export const asMember = (environment: RulesTestEnvironment, { uid }: Credentials): Firestore =>
  environment.authenticatedContext(uid).firestore() as unknown as Firestore;

export const readDocument = (environment: RulesTestEnvironment, path: string): Promise<DocumentData | undefined> =>
  asServer(environment, async (database) => (await getDoc(doc(database, path))).data());

export const readCollection = (environment: RulesTestEnvironment, path: string): Promise<DocumentData[]> =>
  asServer(environment, async (database) =>
    (await getDocs(collection(database, path))).docs.map((item) => ({ id: item.id, ...item.data() })));

export type CallableOutcome = { ok: true; data: unknown } | { ok: false; status: string; message: string };

/** Llama a una Cloud Function con el token real del miembro, como lo haría un cliente modificado. */
export const callAs = async (member: Credentials, name: string, data: unknown = {}): Promise<CallableOutcome> => {
  const response = await fetch(`${functionsOrigin}/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${await signInForToken(member)}` },
    body: JSON.stringify({ data }),
  });
  const body = await response.json() as { result?: unknown; error?: { status: string; message: string } };
  return body.error ? { ok: false, ...body.error } : { ok: true, data: body.result };
};

export const seedCongregation = async (environment: RulesTestEnvironment, name = 'Congregación E2E'): Promise<string> => {
  const congregationId = `e2e-congregation-${randomUUID()}`;
  await asServer(environment, (database) => setDoc(doc(database, 'congregations', congregationId), {
    name, isActive: true, active: true, enabled: true,
    disabled: false, deactivated: false, accessDisabled: false, status: 'active',
    activeUsersLimit: 100,
    plan: { key: 'omp_80', activeUsersLimit: 100 },
    billing: { enabled: false, provider: 'exempt', status: 'exempt', adminRestricted: false },
  }));
  return congregationId;
};

const DERIVED_PERMISSIONS_TIMEOUT_MS = 20_000;

/** La función real materializa los permisos del cargo; sin ellos las reglas aún negarían el acceso. */
const waitForDerivedPermissions = async (environment: RulesTestEnvironment, uid: string): Promise<void> => {
  const deadline = Date.now() + DERIVED_PERMISSIONS_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if ((await readDocument(environment, `users/${uid}`))?.derivedPermissions) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`reconcileDerivedPermissionsOnUserWrite no calculó los permisos de ${uid}.`);
};

export const seedMember = async (
  environment: RulesTestEnvironment, congregationId: string, profile: ProfileName | MemberProfile,
): Promise<Member> => {
  const definition: MemberProfile = typeof profile === 'string' ? PROFILES[profile] : profile;
  const email = `e2e-${randomUUID()}@example.invalid`;
  const uid = await createAccount(email);
  await asServer(environment, (database) =>
    setDoc(doc(database, 'users', uid), buildUserDocument(definition, { uid, email, congregationId })));
  // Coordinador y secretario no llevan departamento: su acceso viene del rol admin.
  if (definition.assignments?.some(({ department }) => department)) await waitForDerivedPermissions(environment, uid);
  return { uid, email, password: E2E_PASSWORD, congregationId, displayName: definition.displayName };
};

/** Congregación independiente con las cuentas pedidas. Cada prueba crea la suya. */
export const seedMembers = async <Name extends ProfileName>(
  environment: RulesTestEnvironment, names: readonly Name[], congregationName?: string,
): Promise<Members<Name>> => {
  const congregationId = await seedCongregation(environment, congregationName);
  const members = await Promise.all(names.map(async (name) => [name, await seedMember(environment, congregationId, name)] as const));
  return { congregationId, members: Object.fromEntries(members) as Record<Name, Member> };
};
