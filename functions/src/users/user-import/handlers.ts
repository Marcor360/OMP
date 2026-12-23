import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { criticalCallableOptions } from '../../shared/callable-security.js';
import {
  IMPORT_CHUNK_SIZE,
  type UserImportEntry,
  type UserImportPreview,
  type UserImportResult,
  type UserImportTemplate,
} from '../../shared/user-import.js';
import { isSystemPrincipalUser } from '../../user-protection.js';
import { createUser, deleteUser, updateUser, type AdminRequest } from '../admin-handlers.js';
import { listCongregationUserDocs } from '../assignment-uniqueness.js';
import { assertAdministrativeBillingAccess, getRequesterProfile } from '../authorization.js';
import { readActiveUsersLimit } from '../capacity.js';
import { normalizeText } from '../parsers.js';
import { parseImportEntries } from './entries.js';
import { withUserImportLease } from './lease.js';
import { countSeats, planUserImport, type ImportUser, type PlannedEntry } from './plan.js';
import { toCreateData, toImportRow, toUpdateData } from './rows.js';

type Requester = { uid: string; congregationId: string };
type StoredUser = ImportUser & { profile: Record<string, unknown> };

const applyOptions = { ...criticalCallableOptions, timeoutSeconds: 300 };

/** La plantilla cambia roles, cargos y contrasenas iniciales: no se delega. */
const authorizeAdmin = async (request: AdminRequest): Promise<Requester> => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
  const { role, congregationId } = await getRequesterProfile(uid);
  if (role !== 'admin') {
    throw new HttpsError('permission-denied', 'Solo un administrador puede usar la carga masiva de usuarios.');
  }
  await assertAdministrativeBillingAccess(congregationId);
  return { uid, congregationId };
};

const loadUsers = async (congregationId: string): Promise<StoredUser[]> =>
  (await listCongregationUserDocs({ congregationId })).map((doc) => {
    const profile = doc.data();
    return {
      uid: doc.id,
      name: normalizeText(profile.displayName) ?? normalizeText(profile.email) ?? doc.id,
      row: toImportRow(profile),
      isProtected: isSystemPrincipalUser(profile),
      profile,
    };
  });

const readEntries = (data: unknown): unknown => (data as { entries?: unknown } | null)?.entries;

export const getUserImportTemplateByAdmin = onCall(criticalCallableOptions, async (request): Promise<UserImportTemplate> => {
  const { congregationId } = await authorizeAdmin(request);
  const users = (await loadUsers(congregationId))
    .filter(({ isProtected }) => !isProtected)
    .sort((left, right) => left.name.localeCompare(right.name, 'es'))
    .map(({ uid, row }) => ({ uid, row }));
  return { congregationId, users };
});

export const previewUserImportByAdmin = onCall(criticalCallableOptions, async (request): Promise<UserImportPreview> => {
  const { uid, congregationId } = await authorizeAdmin(request);
  const entries = parseImportEntries(readEntries(request.data));
  const [users, limit] = await Promise.all([loadUsers(congregationId), readActiveUsersLimit(congregationId)]);
  const plan = planUserImport(entries, users, uid);
  return { items: plan.map(({ item }) => item), seats: { ...countSeats(plan, users), limit } };
});

const execute = async (
  requester: Requester,
  { entry, item, target, current }: PlannedEntry,
  profiles: Map<string, Record<string, unknown>>
): Promise<string | undefined> => {
  const auth = { uid: requester.uid };
  if (item.action === 'create') {
    return (await createUser({ auth, data: toCreateData(entry, requester.congregationId) })).email;
  }
  if (!current || item.action === 'unchanged') return undefined;
  if (item.action === 'delete') {
    await deleteUser({ auth, data: { uid: current.uid } });
    return undefined;
  }
  const data = toUpdateData(target, item.changes.map(({ field }) => field), profiles.get(current.uid) ?? {});
  await updateUser({ auth, data: { uid: current.uid, data } });
  return undefined;
};

const applyEntry = async (
  requester: Requester,
  planned: PlannedEntry,
  profiles: Map<string, Record<string, unknown>>
): Promise<UserImportResult> => {
  const { line, name, action, errors } = planned.item;
  if (errors.length > 0) return { line, name, action, ok: false, errors };
  try {
    const email = await execute(requester, planned, profiles);
    return { line, name, action, ok: true, ...(email ? { email } : {}) };
  } catch (error) {
    if (!(error instanceof HttpsError)) logger.error('User import row failed', { line, action, error });
    return { line, name, action, ok: false, message: error instanceof HttpsError ? error.message : '' };
  }
};

const applyEntries = async (requester: Requester, entries: UserImportEntry[], confirmDeletes: boolean): Promise<UserImportResult[]> => {
  const users = await loadUsers(requester.congregationId);
  const profiles = new Map(users.map(({ uid, profile }) => [uid, profile]));
  const plan = planUserImport(entries, users, requester.uid);
  if (!confirmDeletes) {
    plan.filter(({ item }) => item.action === 'delete')
      .forEach(({ item }) => item.errors.push({ code: 'deleteNotConfirmed', field: 'status' }));
  }

  // En serie: el orden libera cargos y lugares antes de ocuparlos.
  const results: UserImportResult[] = [];
  for (const planned of plan) results.push(await applyEntry(requester, planned, profiles));
  return results;
};

/** Aplica un bloque. Vuelve a comparar con los datos actuales: reenviarlo no duplica usuarios. */
export const applyUserImportByAdmin = onCall(applyOptions, async (request): Promise<{ results: UserImportResult[] }> => {
  const requester = await authorizeAdmin(request);
  const entries = parseImportEntries(readEntries(request.data), IMPORT_CHUNK_SIZE);
  const confirmDeletes = (request.data as { confirmDeletes?: unknown }).confirmDeletes === true;

  const results = await withUserImportLease(requester.congregationId, () => applyEntries(requester, entries, confirmDeletes));
  const applied = results.filter(({ ok, action }) => ok && action !== 'unchanged');
  if (applied.length > 0) {
    const count = (action: UserImportResult['action']) => applied.filter((result) => result.action === action).length;
    await getFirestore().collection('congregations').doc(requester.congregationId).collection('changeLogs').add({
      action: 'users_imported',
      congregationId: requester.congregationId,
      created: count('create'),
      updated: count('update'),
      deleted: count('delete'),
      performedBy: requester.uid,
      performedAt: FieldValue.serverTimestamp(),
    });
  }
  return { results };
});
