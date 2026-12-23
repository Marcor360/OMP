import type { UserImportEntry, UserImportIssue, UserImportItem } from '@/functions/src/shared/user-import';

const hasOnly = ({ errors }: UserImportItem, code: UserImportIssue['code']): boolean =>
  errors.length > 0 && errors.every((error) => error.code === code);

/**
 * Quita las altas y eliminaciones que si llegaron al servidor aunque la respuesta se perdiera.
 * Solo vale al reintentar: la primera revision ya comprobo que esas filas eran validas.
 */
export const withoutCompletedItems = (items: UserImportItem[], entries: UserImportEntry[]): UserImportItem[] => {
  const deletedLines = new Set(entries.filter(({ row }) => row.status === 'delete').map(({ line }) => line));
  return items.filter((item) =>
    !(item.action === 'create' && hasOnly(item, 'duplicateUser'))
    && !(deletedLines.has(item.line) && hasOnly(item, 'unknownId')));
};
