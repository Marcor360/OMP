import { httpsCallable } from 'firebase/functions';

import {
  IMPORT_CHUNK_SIZE,
  type UserImportEntry,
  type UserImportPreview,
  type UserImportResult,
  type UserImportTemplate,
} from '@/functions/src/shared/user-import';
import { functions } from '@/src/lib/firebase/app';
import { invalidateCacheEntry } from '@/src/services/repositories/firestore-cache-first';
import { clearSessionCacheByPrefix } from '@/src/services/repositories/session-cache';

/** Igual al limite de applyUserImportByAdmin. */
const APPLY_TIMEOUT_MS = 300_000;

let importVersion = 0;

/** Cambia con cada carga aplicada: permite recargar listas ya abiertas solo cuando hace falta. */
export const getUserImportVersion = (): number => importVersion;

export const getUserImportTemplate = async (): Promise<UserImportTemplate> =>
  (await httpsCallable<void, UserImportTemplate>(functions, 'getUserImportTemplateByAdmin')()).data;

export const previewUserImport = async (entries: UserImportEntry[]): Promise<UserImportPreview> =>
  (await httpsCallable<{ entries: UserImportEntry[] }, UserImportPreview>(functions, 'previewUserImportByAdmin')({ entries })).data;

/** Aplica por bloques y en serie. Si uno falla, los anteriores ya se informaron con `onProgress`. */
export const applyUserImport = async (
  entries: UserImportEntry[],
  confirmDeletes: boolean,
  onProgress: (results: UserImportResult[]) => void
): Promise<void> => {
  const apply = httpsCallable<{ entries: UserImportEntry[]; confirmDeletes: boolean }, { results: UserImportResult[] }>(
    functions, 'applyUserImportByAdmin', { timeout: APPLY_TIMEOUT_MS }
  );
  try {
    for (let start = 0; start < entries.length; start += IMPORT_CHUNK_SIZE) {
      onProgress((await apply({ entries: entries.slice(start, start + IMPORT_CHUNK_SIZE), confirmDeletes })).data.results);
    }
  } finally {
    importVersion += 1;
    clearSessionCacheByPrefix('query:users/');
    await Promise.all(entries.flatMap(({ uid }) => (uid ? [invalidateCacheEntry(`users/${uid}`)] : [])));
  }
};
