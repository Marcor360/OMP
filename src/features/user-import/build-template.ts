import type { UserImportTemplate } from '@/functions/src/shared/user-import';
import { buildTemplateColumns, type Translate } from '@/src/features/user-import/template-columns';
import {
  COLUMN_KEY_PREFIX,
  HEADER_ROWS,
  REFERENCE_CONGREGATION_KEY,
  REFERENCE_SHEET,
  REFERENCE_VERSION_KEY,
  TEMPLATE_VERSION,
} from '@/src/features/user-import/template-format';
import { columnName, writeWorkbook, type Sheet, type SheetCell } from '@/src/features/user-import/xlsx/write-workbook';

/** Alcanza para llenar el plan mayor en una sola carga. */
const BLANK_ROWS = 300;
const LISTS_SHEET = 'Listas';
const INSTRUCTIONS = [
  'intro', 'id', 'status', 'new', 'password', 'unchanged', 'frequency', 'functions', 'permissions', 'privacy',
] as const;

const buildInstructions = (t: Translate): Sheet => ({
  name: t('users.import.sheet.instructions'),
  widths: [100],
  rows: [
    [{ text: t('users.import.title'), style: 'title' }],
    ...INSTRUCTIONS.map((key): SheetCell[] => [{ text: t(`users.import.instructions.${key}`), style: 'text' }]),
  ],
});

/** Plantilla con los usuarios actuales, listas desplegables y solo el ID bloqueado. */
export const buildUserTemplate = ({ congregationId, users }: UserImportTemplate, t: Translate): Uint8Array<ArrayBuffer> => {
  const columns = buildTemplateColumns(t, users.map(({ row }) => row));
  const blankRow = columns.map(({ key }): SheetCell => ({ text: '', style: key === 'uid' ? 'locked' : 'editable' }));
  const lists = columns.filter(({ options }) => options);
  const longestList = Math.max(...lists.map(({ options = [] }) => options.length));

  return writeWorkbook([
    {
      name: t('users.import.sheet.users'),
      widths: columns.map(({ width }) => width),
      frozenRows: HEADER_ROWS,
      frozenColumns: 3,
      hiddenFirstRow: true,
      isProtected: true,
      rows: [
        columns.map(({ key }) => ({ text: COLUMN_KEY_PREFIX + key, style: 'locked' })),
        columns.map(({ label, group }) => ({ text: label, style: `header${group}` })),
        ...users.map(({ uid, row }) => columns.map(({ key, write }): SheetCell =>
          (key === 'uid' ? { text: uid, style: 'locked' } : { text: write(row), style: 'editable' }))),
        ...Array.from({ length: BLANK_ROWS }, () => blankRow),
      ],
      dropdowns: lists.map(({ key, options = [] }, index) => ({
        column: columns.findIndex((column) => column.key === key),
        source: `${LISTS_SHEET}!$${columnName(index)}$1:$${columnName(index)}$${options.length}`,
      })),
    },
    buildInstructions(t),
    {
      name: LISTS_SHEET,
      visibility: 'hidden',
      widths: lists.map(() => 20),
      rows: Array.from({ length: longestList }, (_item, index) => lists.map(({ options = [] }) => ({ text: options[index] ?? '' }))),
    },
    {
      name: REFERENCE_SHEET,
      visibility: 'veryHidden',
      widths: [20, 20],
      rows: [
        [{ text: REFERENCE_VERSION_KEY }, { text: TEMPLATE_VERSION }],
        [{ text: REFERENCE_CONGREGATION_KEY }, { text: congregationId }],
        ...users.map(({ uid, row }) => [{ text: uid }, { text: JSON.stringify(row) }]),
      ],
    },
  ]);
};
