import { meetingParts } from '@/functions/src/shared/meeting-parts';
import { ALWAYS_MONTHLY_LIMIT } from '@/functions/src/shared/monthly-limits';
import {
  importParticipations,
  importRowName,
  type UserImportEntry,
  type UserImportIssue,
  type UserImportItem,
  type UserImportRow,
} from '@/functions/src/shared/user-import';
import {
  ALWAYS_LABELS,
  APPOINTMENT_LABELS,
  FUNCTION_KEYS,
  functionLabel,
  GENDER_LABELS,
  type OptionLabels,
  PIONEER_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  type Translate,
  YES_NO_LABELS,
} from '@/src/features/user-import/template-columns';
import {
  COLUMN_KEY_PREFIX,
  HEADER_ROWS,
  REFERENCE_CONGREGATION_KEY,
  REFERENCE_SHEET,
  REFERENCE_VERSION_KEY,
  TEMPLATE_VERSION,
} from '@/src/features/user-import/template-format';
import { readWorkbook, type SheetRows } from '@/src/features/user-import/xlsx/read-workbook';
import { LANGUAGE_OPTIONS } from '@/src/i18n/language-options';
import { translate, translateActive } from '@/src/i18n/translate';
import { AppError } from '@/src/utils/errors/errors';

export interface ParsedTemplate {
  entries: UserImportEntry[];
  /** Filas con celdas que no se entienden: hay que corregirlas antes de comparar. */
  invalidItems: UserImportItem[];
}

const translators: Translate[] = LANGUAGE_OPTIONS.map(({ code }) => (key, vars) => translate(code, key, vars));

const comparable = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Acepta la etiqueta en cualquier idioma de la app: la plantilla pudo descargarse en otro. */
const matchOption = <T extends string>(text: string, labels: OptionLabels<T>): T | undefined =>
  (Object.keys(labels) as T[]).find((key) => translators.some((t) => comparable(t(labels[key])) === comparable(text)));

const matchFunction = (text: string, preferred: readonly string[]): string | undefined =>
  [...preferred, ...FUNCTION_KEYS].find((key) => translators.some((t) => comparable(functionLabel(key, t)) === comparable(text)));

class RowReader {
  readonly issues: UserImportIssue[] = [];

  constructor(private readonly cells: Map<string, string>, private readonly base?: UserImportRow) {}

  private text(key: string): string {
    return this.cells.get(key) ?? '';
  }

  private invalid(field: keyof UserImportRow, value: string): void {
    this.issues.push({ code: 'invalidValue', field, value });
  }

  /** Vacio vale `blank`; si no hay valor por omision, la celda es obligatoria. */
  private option<T extends string>(field: keyof UserImportRow, labels: OptionLabels<T>, blank: T | undefined, fallback: T): T {
    const text = this.text(field);
    if (!text) {
      if (blank === undefined) this.issues.push({ code: 'required', field });
      return blank ?? fallback;
    }
    const option = matchOption(text, labels);
    if (option === undefined) this.invalid(field, text);
    return option ?? fallback;
  }

  private yesNo(key: string, field: keyof UserImportRow): boolean {
    const text = this.text(key);
    const option = text ? matchOption(text, YES_NO_LABELS) : 'no';
    if (option === undefined) this.invalid(field, text);
    return option === 'yes';
  }

  private limit(field: 'monthlyLimit' | 'outgoingTalksLimit' | 'meetingPartsLimit'): number | null {
    const text = this.text(field);
    if (!text) return null;
    if (matchOption(text, ALWAYS_LABELS)) return ALWAYS_MONTHLY_LIMIT;
    const limit = Number(text);
    if (Number.isInteger(limit) && limit >= 1 && limit <= ALWAYS_MONTHLY_LIMIT) return limit;
    this.invalid(field, text);
    return null;
  }

  private functions(): string[] {
    const texts = Array.from(this.cells).filter(([key]) => key.startsWith('functions.')).map(([, text]) => text);
    const keys = texts.map((text) => {
      const key = matchFunction(text, this.base?.functions ?? []);
      if (!key) this.invalid('functions', text);
      return key;
    });
    return [...new Set(keys.filter((key): key is string => Boolean(key)))];
  }

  read(isNew: boolean): UserImportRow {
    const status = this.option<UserImportRow['status']>('status', STATUS_LABELS, isNew ? 'active' : undefined, 'active');
    // Para eliminar solo cuenta el estado: el resto de la fila puede haberse borrado.
    if (status === 'delete' && this.base) return { ...this.base, status };
    return {
      status,
      firstName: this.text('firstName'),
      middleName: this.text('middleName'),
      lastName: this.text('lastName'),
      secondLastName: this.text('secondLastName'),
      phone: this.text('phone'),
      gender: this.text('gender') ? this.option('gender', GENDER_LABELS, undefined, 'masculino') : '',
      role: this.option('role', ROLE_LABELS, isNew ? 'user' : undefined, 'user'),
      appointment: this.option('appointment', APPOINTMENT_LABELS, 'none', 'none'),
      pioneer: this.option('pioneer', PIONEER_LABELS, 'none', 'none'),
      functions: this.functions(),
      monthlyLimit: this.limit('monthlyLimit'),
      once: this.yesNo('once', 'once'),
      participation: importParticipations.filter((item) => this.yesNo(`participation.${item}`, 'participation')),
      outgoingTalksLimit: this.limit('outgoingTalksLimit') ?? ALWAYS_MONTHLY_LIMIT,
      meetingPartsLimit: this.limit('meetingPartsLimit') ?? ALWAYS_MONTHLY_LIMIT,
      meetingParts: meetingParts.filter((part) => this.yesNo(`meetingParts.${part}`, 'meetingParts')),
    };
  }
}

const readColumns = (rows: SheetRows): Map<number, string> =>
  new Map(Array.from(rows.get(1) ?? [])
    .filter(([, text]) => text.startsWith(COLUMN_KEY_PREFIX))
    .map(([column, text]) => [column, text.slice(COLUMN_KEY_PREFIX.length)]));

const openWorkbook = (bytes: Uint8Array): Map<string, SheetRows> => {
  try {
    return readWorkbook(bytes);
  } catch (error) {
    throw new AppError(translateActive('users.import.error.unreadable'), undefined, error);
  }
};

const readBase = (text: string | undefined): UserImportRow | undefined => {
  try {
    return text ? JSON.parse(text) as UserImportRow : undefined;
  } catch {
    return undefined;
  }
};

/** Convierte el Excel en filas para el servidor. Lanza si no es una plantilla de esta congregacion. */
export const parseUserTemplate = (bytes: Uint8Array, congregationId: string): ParsedTemplate => {
  const workbook = openWorkbook(bytes);
  const rows = Array.from(workbook.values()).find((sheet) => Array.from(readColumns(sheet).values()).includes('uid'));
  if (!rows) throw new AppError(translateActive('users.import.error.notTemplate'));

  // Falta si alguien copio las celdas a otro libro: se compara directamente con los datos actuales.
  const reference = new Map(Array.from(workbook.get(REFERENCE_SHEET)?.values() ?? [], (cells) => [cells.get(0), cells.get(1)]));
  const version = reference.get(REFERENCE_VERSION_KEY);
  if (version && version !== TEMPLATE_VERSION) throw new AppError(translateActive('users.import.error.oldTemplate'));
  const owner = reference.get(REFERENCE_CONGREGATION_KEY);
  if (owner && owner !== congregationId) throw new AppError(translateActive('users.import.error.otherCongregation'));

  const columns = readColumns(rows);
  const parsed: ParsedTemplate = { entries: [], invalidItems: [] };
  for (const [line, values] of rows) {
    if (line <= HEADER_ROWS) continue;
    const cells = new Map(Array.from(values).flatMap(([column, text]) => {
      const key = columns.get(column);
      return key ? [[key, text] as const] : [];
    }));
    if (cells.size === 0) continue;

    const uid = cells.get('uid');
    const base = uid ? readBase(reference.get(uid)) : undefined;
    const reader = new RowReader(cells, base);
    const row = reader.read(!uid);
    const password = cells.get('password');
    parsed.entries.push({ line, ...(uid ? { uid } : {}), ...(password ? { password } : {}), row, ...(base ? { base } : {}) });
    if (reader.issues.length > 0) {
      parsed.invalidItems.push({ line, uid, name: importRowName(row), action: 'unchanged', changes: [], errors: reader.issues });
    }
  }
  if (parsed.entries.length === 0) throw new AppError(translateActive('users.import.error.empty'));
  return parsed;
};
