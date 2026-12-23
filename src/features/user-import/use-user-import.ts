import { useEffect, useState } from 'react';

import type { UserImportEntry, UserImportItem, UserImportPreview, UserImportResult } from '@/functions/src/shared/user-import';
import { readExcelFile } from '@/src/features/user-import/file-picker';
import { applyUserImport, previewUserImport } from '@/src/services/users/user-import-service';
import { formatFirestoreError } from '@/src/utils/errors/errors';

export type UserImportState =
  | { step: 'choose'; error?: string }
  | { step: 'reading' }
  | { step: 'review'; entries: UserImportEntry[]; items: UserImportItem[]; seats?: UserImportPreview['seats'] }
  | { step: 'applying'; done: number; total: number }
  | { step: 'results'; results: UserImportResult[]; pending: UserImportEntry[]; error?: string };

/** Alta que si llego al servidor aunque la respuesta se perdiera. */
const wasAlreadyCreated = ({ action, errors }: UserImportItem): boolean =>
  action === 'create' && errors.length > 0 && errors.every(({ code }) => code === 'duplicateUser');

const useLeaveWarning = (isActive: boolean): void => {
  useEffect(() => {
    if (!isActive) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isActive]);
};

export const useUserImport = (congregationId: string) => {
  const [state, setState] = useState<UserImportState>({ step: 'choose' });
  useLeaveWarning(state.step === 'applying');

  const review = async (load: () => Promise<Extract<UserImportState, { step: 'review' }>>): Promise<void> => {
    setState({ step: 'reading' });
    try {
      setState(await load());
    } catch (error) {
      setState({ step: 'choose', error: formatFirestoreError(error) });
    }
  };

  const chooseFile = (file: File): Promise<void> => review(async () => {
    const [bytes, { parseUserTemplate }] = await Promise.all([
      readExcelFile(file), import('@/src/features/user-import/parse-template'),
    ]);
    const { entries, invalidItems } = parseUserTemplate(bytes, congregationId);
    return invalidItems.length > 0
      ? { step: 'review', entries, items: invalidItems }
      : { step: 'review', entries, ...(await previewUserImport(entries)) };
  });

  const reviewPending = (pending: UserImportEntry[]): Promise<void> => review(async () => {
    const { items, seats } = await previewUserImport(pending);
    return { step: 'review', entries: pending, items: items.filter((item) => !wasAlreadyCreated(item)), seats };
  });

  const apply = async (entries: UserImportEntry[], items: UserImportItem[], confirmDeletes: boolean): Promise<void> => {
    const byLine = new Map(entries.map((entry) => [entry.line, entry]));
    // Se conserva el orden del servidor: primero quien libera un cargo, despues quien lo ocupa.
    const changes = items
      .filter(({ action }) => action !== 'unchanged')
      .flatMap(({ line }) => byLine.get(line) ?? []);
    const results: UserImportResult[] = [];
    const finish = (error?: string) => {
      const applied = new Set(results.filter(({ ok }) => ok).map(({ line }) => line));
      setState({ step: 'results', results, pending: changes.filter(({ line }) => !applied.has(line)), error });
    };

    setState({ step: 'applying', done: 0, total: changes.length });
    try {
      await applyUserImport(changes, confirmDeletes, (chunk) => {
        results.push(...chunk);
        setState({ step: 'applying', done: results.length, total: changes.length });
      });
      finish();
    } catch (error) {
      finish(formatFirestoreError(error));
    }
  };

  return { state, chooseFile, reviewPending, apply, restart: () => setState({ step: 'choose' }) };
};
