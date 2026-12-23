import type { UserImportEntry, UserImportIssue, UserImportItem, UserImportRow } from '@/functions/src/shared/user-import';
import { withoutCompletedItems } from '@/src/features/user-import/pending-items';

const entry = (line: number, status: UserImportRow['status']): UserImportEntry =>
  ({ line, row: { status } as UserImportRow });
const item = (line: number, action: UserImportItem['action'], ...codes: UserImportIssue['code'][]): UserImportItem =>
  ({ line, name: `Fila ${line}`, action, changes: [], errors: codes.map((code) => ({ code, field: 'uid' })) });

describe('withoutCompletedItems', () => {
  it('quita las altas y eliminaciones que ya se aplicaron', () => {
    const items = [item(3, 'unchanged', 'unknownId'), item(4, 'create', 'duplicateUser'), item(5, 'update')];
    const entries = [entry(3, 'delete'), entry(4, 'active'), entry(5, 'active')];
    expect(withoutCompletedItems(items, entries).map(({ line }) => line)).toEqual([5]);
  });

  it('conserva los errores que si hay que corregir', () => {
    const items = [
      item(3, 'unchanged', 'unknownId'), item(4, 'create', 'duplicateUser', 'required'), item(5, 'delete', 'ownAccount'),
    ];
    const entries = [entry(3, 'active'), entry(4, 'active'), entry(5, 'delete')];
    expect(withoutCompletedItems(items, entries)).toEqual(items);
  });
});
