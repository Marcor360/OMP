import { requiresElderOrServant } from '../../shared/meeting-parts.js';
import {
  importRowName,
  MIN_IMPORT_PASSWORD_LENGTH,
  type UserImportChange,
  type UserImportEntry,
  type UserImportField,
  type UserImportIssue,
  type UserImportItem,
  type UserImportRow,
} from '../../shared/user-import.js';

export interface ImportUser {
  uid: string;
  name: string;
  row: UserImportRow;
  isProtected: boolean;
}

/** Elemento del plan con lo necesario para aplicarlo. */
export interface PlannedEntry {
  entry: UserImportEntry;
  item: UserImportItem;
  /** Fila final: la actual mas lo editado. */
  target: UserImportRow;
  current?: ImportUser;
}

const NAME_FIELDS: UserImportField[] = ['firstName', 'middleName', 'lastName', 'secondLastName'];
const ACTION_ORDER: UserImportItem['action'][] = ['delete', 'update', 'create', 'unchanged'];

const isSame = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);

const nameWords = (name: string): string[] =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const nameKey = (name: string): string => nameWords(name).join(' ');

/** "Juan Perez" y "Juan Carlos Perez Lopez": uno contiene todas las palabras del otro. */
const isSimilarName = (left: string, right: string): boolean => {
  const [short, long] = [nameWords(left), nameWords(right)].sort((a, b) => a.length - b.length);
  return short.length >= 2 && short.every((word) => long.includes(word));
};

const requiresAdminElder = (key: string): boolean => key === 'coordinador:' || key === 'secretario:';
/** Cargos que solo puede tener una persona activa, como en assertAssignmentUniqueness. */
const exclusiveFunctions = (row: UserImportRow | undefined): string[] =>
  row?.status === 'active' ? row.functions.filter((key) => requiresAdminElder(key) || key.startsWith('encargado:')) : [];

const compareRow = (entry: UserImportEntry, current: UserImportRow) => {
  const { row, base = current } = entry;
  const changes: UserImportChange[] = [];
  const errors: UserImportIssue[] = [];
  for (const field of Object.keys(row) as UserImportField[]) {
    if (isSame(row[field], base[field]) || isSame(row[field], current[field])) continue;
    if (isSame(base[field], current[field])) changes.push({ field, from: current[field], to: row[field] });
    else errors.push({ code: 'conflict', field });
  }
  return { changes, errors };
};

const validateTarget = (target: UserImportRow, changed: (field: UserImportField) => boolean, previous?: UserImportRow): UserImportIssue[] => {
  const errors: UserImportIssue[] = [];
  const required: UserImportField[] = NAME_FIELDS.some(changed) ? ['firstName', 'lastName'] : [];
  if (changed('gender')) required.push('gender');
  required.filter((field) => !target[field]).forEach((field) => errors.push({ code: 'required', field }));

  if (changed('functions') || changed('role') || changed('appointment')) {
    if (target.functions.some(requiresAdminElder) && (target.role !== 'admin' || target.appointment !== 'elder')) {
      errors.push({ code: 'adminElderRequired', field: 'functions' });
    }
    if (target.functions.filter(requiresAdminElder).length > 1) {
      errors.push({ code: 'coordinatorSecretary', field: 'functions' });
    }
  }

  const participationChanged = changed('monthlyLimit') || changed('once') || changed('participation');
  const needsLimit = target.once || target.participation.length > 0 || (previous?.monthlyLimit ?? null) !== null;
  if (participationChanged && target.monthlyLimit === null && needsLimit) {
    errors.push({ code: 'limitRequired', field: 'monthlyLimit' });
  }

  const added = target.meetingParts.filter((part) => !previous?.meetingParts.includes(part));
  if (target.appointment === 'none' && added.some(requiresElderOrServant)) {
    errors.push({ code: 'partRequiresAppointment', field: 'meetingParts' });
  }
  return errors;
};

const planExisting = (entry: UserImportEntry, current: ImportUser, requesterUid: string): PlannedEntry => {
  const item: UserImportItem = {
    line: entry.line, uid: current.uid, name: current.name, action: 'unchanged', changes: [], errors: [],
  };
  if (entry.password) item.errors.push({ code: 'passwordExisting', field: 'password' });

  if (entry.row.status === 'delete') {
    if (current.uid === requesterUid) item.errors.push({ code: 'ownAccount', field: 'status' });
    return { entry, current, item: { ...item, action: 'delete' }, target: { ...current.row, status: 'delete' } };
  }

  const { changes, errors } = compareRow(entry, current.row);
  const target = { ...current.row, ...Object.fromEntries(changes.map(({ field, to }) => [field, to])) } as UserImportRow;
  const changed = (field: UserImportField) => changes.some((change) => change.field === field);
  item.changes = changes;
  item.errors.push(...errors, ...validateTarget(target, changed, current.row));
  if (changes.length > 0) item.action = 'update';
  if (current.uid === requesterUid && (changed('status') || changed('role'))) {
    item.errors.push({ code: 'ownAccount', field: changed('status') ? 'status' : 'role' });
  }
  return { entry, current, item, target };
};

const planNew = (entry: UserImportEntry): PlannedEntry => {
  const { row, line, password = '' } = entry;
  const errors = validateTarget(row, () => true);
  if (row.status === 'delete') errors.push({ code: 'deleteNew', field: 'status' });
  if (password.length < MIN_IMPORT_PASSWORD_LENGTH) errors.push({ code: 'passwordShort', field: 'password' });
  return { entry, target: row, item: { line, name: importRowName(row), action: 'create', changes: [], errors } };
};

const planEntry = (entry: UserImportEntry, users: Map<string, ImportUser>, requesterUid: string): PlannedEntry => {
  if (!entry.uid) return planNew(entry);
  const current = users.get(entry.uid);
  if (current && !current.isProtected) return planExisting(entry, current, requesterUid);
  return {
    entry,
    target: entry.row,
    item: {
      line: entry.line,
      uid: entry.uid,
      name: importRowName(entry.row),
      action: 'unchanged',
      changes: [],
      errors: [{ code: current ? 'protectedAccount' : 'unknownId', field: 'uid' }],
    },
  };
};

const flagRepeatedIds = (plan: PlannedEntry[]): void => {
  const seen = new Set<string>();
  for (const { item } of plan) {
    if (!item.uid) continue;
    if (seen.has(item.uid)) item.errors.push({ code: 'duplicateId', field: 'uid' });
    seen.add(item.uid);
  }
};

/** Impide crear, o renombrar, a alguien con el nombre de otra persona de la congregacion o del archivo. */
const flagRepeatedNames = (plan: PlannedEntry[], users: ImportUser[]): void => {
  const inFile = new Map<string, number>();
  for (const { item, target } of plan) {
    const renamed = item.changes.some(({ field }) => NAME_FIELDS.includes(field));
    if (item.action !== 'create' && !renamed) continue;
    const name = importRowName(target);
    const key = nameKey(name);
    if (!key) continue;

    const others = users.filter(({ uid }) => uid !== item.uid);
    const existing = others.find((user) => nameKey(user.name) === key);
    const line = inFile.get(key);
    if (existing) item.errors.push({ code: 'duplicateUser', field: 'firstName', value: existing.name });
    else if (line !== undefined) item.errors.push({ code: 'duplicateInFile', field: 'firstName', value: String(line) });
    else if (item.action === 'create') {
      const similar = others.find((user) => isSimilarName(user.name, name));
      if (similar) item.similarTo = similar.name;
    }
    inFile.set(key, line ?? item.line);
  }
};

const flagTakenFunctions = (plan: PlannedEntry[], users: ImportUser[]): void => {
  const byUid = new Map(plan.flatMap((planned) => planned.current ? [[planned.current.uid, planned] as const] : []));
  const holders = new Map<string, { name: string; planned?: PlannedEntry }[]>();
  const hold = (row: UserImportRow, name: string, planned?: PlannedEntry) =>
    exclusiveFunctions(row).forEach((key) => holders.set(key, [...holders.get(key) ?? [], { name, planned }]));
  users.forEach((user) => {
    const planned = byUid.get(user.uid);
    hold(planned?.target ?? user.row, user.name, planned);
  });
  plan.filter(({ item }) => item.action === 'create').forEach((planned) => hold(planned.target, planned.item.name, planned));

  for (const [key, people] of holders) {
    if (people.length < 2) continue;
    people.forEach(({ planned }) => {
      if (!planned || exclusiveFunctions(planned.current?.row).includes(key)) return;
      const other = people.find((person) => person.planned !== planned);
      planned.item.errors.push({ code: 'functionTaken', field: 'functions', value: other?.name });
    });
  }
};

/** Primero quien libera un cargo o un lugar y despues quien lo ocupa. */
const sortForApplying = (plan: PlannedEntry[]): PlannedEntry[] => {
  const freesSeat = ({ current, target }: PlannedEntry) => current?.row.status === 'active' && target.status !== 'active';
  const rank = (planned: PlannedEntry) => (freesSeat(planned) ? 0 : 1 + ACTION_ORDER.indexOf(planned.item.action));
  const pending = [...plan].sort((left, right) => rank(left) - rank(right) || left.entry.line - right.entry.line);
  const sorted: PlannedEntry[] = [];

  while (pending.length > 0) {
    const next = pending.findIndex((planned) => {
      const own = exclusiveFunctions(planned.current?.row);
      const gained = exclusiveFunctions(planned.target).filter((key) => !own.includes(key));
      return !pending.some((other) => other !== planned
        && exclusiveFunctions(other.current?.row).some((key) => gained.includes(key)));
    });
    if (next < 0) {
      // Dos personas que intercambian cargos: el servidor nunca acepta dos encargados a la vez.
      pending.filter(({ item }) => item.errors.length === 0)
        .forEach(({ item }) => item.errors.push({ code: 'functionSwap', field: 'functions' }));
      return [...sorted, ...pending];
    }
    sorted.push(...pending.splice(next, 1));
  }
  return sorted;
};

/** Compara el archivo con los usuarios actuales. No escribe nada. */
export const planUserImport = (entries: UserImportEntry[], users: ImportUser[], requesterUid: string): PlannedEntry[] => {
  const byUid = new Map(users.map((user) => [user.uid, user]));
  const plan = entries.map((entry) => planEntry(entry, byUid, requesterUid));
  flagRepeatedIds(plan);
  flagRepeatedNames(plan, users);
  flagTakenFunctions(plan, users);
  return sortForApplying(plan);
};

export const countSeats = (plan: PlannedEntry[], users: ImportUser[]): { active: number; after: number } => {
  const active = users.filter(({ row }) => row.status === 'active').length;
  const change = plan.reduce((total, { current, target, item }) => {
    if (item.action === 'unchanged') return total;
    return total + Number(target.status === 'active') - Number(current?.row.status === 'active');
  }, 0);
  return { active, after: active + change };
};
