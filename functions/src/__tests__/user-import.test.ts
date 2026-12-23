import type { UserImportEntry, UserImportRow } from '../shared/user-import.js';
import { parseImportEntries } from '../users/user-import/entries.js';
import { countSeats, planUserImport, type ImportUser } from '../users/user-import/plan.js';
import { toCreateData, toImportRow, toUpdateData } from '../users/user-import/rows.js';

const row = (values: Partial<UserImportRow> = {}): UserImportRow => ({
  status: 'active', firstName: 'Ana', middleName: '', lastName: 'Ruiz', secondLastName: '', phone: '', gender: 'femenino',
  role: 'user', appointment: 'none', pioneer: 'none', functions: [], monthlyLimit: null, once: false,
  participation: [], outgoingTalksLimit: 31, meetingPartsLimit: 31, meetingParts: [], ...values,
});
const user = (uid: string, values: Partial<UserImportRow> = {}, isProtected = false): ImportUser => {
  const data = row({ firstName: uid, ...values });
  return { uid, name: `${data.firstName} ${data.lastName}`, row: data, isProtected };
};
const edit = (current: ImportUser, values: Partial<UserImportRow>, extra: Partial<UserImportEntry> = {}): UserImportEntry => ({
  line: 3, uid: current.uid, row: { ...current.row, ...values }, base: current.row, ...extra,
});
const created = (values: Partial<UserImportRow> = {}, extra: Partial<UserImportEntry> = {}): UserImportEntry => ({
  line: 9, password: 'secreta1', row: row({ firstName: 'Nuevo', ...values }), ...extra,
});
const plan = (entries: UserImportEntry[], users: ImportUser[] = []) => planUserImport(entries, users, 'admin');
const codes = (entries: UserImportEntry[], users: ImportUser[] = []) =>
  plan(entries, users).flatMap(({ item }) => item.errors.map(({ code }) => code));

describe('comparison', () => {
  const luis = user('Luis');

  it('separates unchanged people from edited ones', () => {
    const ana = user('Ana');
    const items = plan([edit(luis, {}), edit(ana, { phone: '555', monthlyLimit: 5, participation: ['microphone'] })], [luis, ana])
      .map(({ item }) => item);
    expect(items).toEqual([
      expect.objectContaining({ uid: 'Ana', action: 'update', errors: [], changes: [
        { field: 'phone', from: '', to: '555' },
        { field: 'monthlyLimit', from: null, to: 5 },
        { field: 'participation', from: [], to: ['microphone'] },
      ] }),
      expect.objectContaining({ uid: 'Luis', action: 'unchanged', changes: [] }),
    ]);
  });

  it('keeps later changes made in OMP when the file did not touch them', () => {
    const today = user('Luis', { phone: '999', role: 'supervisor' });
    const [planned] = plan([edit(luis, { gender: 'masculino' })], [today]);
    expect(planned.item.changes.map(({ field }) => field)).toEqual(['gender']);
    expect(planned.target).toMatchObject({ phone: '999', role: 'supervisor', gender: 'masculino' });
  });

  it('reports a conflict when the same detail changed in both places', () => {
    expect(codes([edit(luis, { phone: '111' })], [user('Luis', { phone: '999' })])).toEqual(['conflict']);
    expect(codes([edit(luis, { phone: '999' })], [user('Luis', { phone: '999' })])).toEqual([]);
  });

  it('compares directly when the file lost its reference data', () => {
    const [planned] = plan([edit(luis, { phone: '111' }, { base: undefined })], [luis]);
    expect(planned.item.changes).toEqual([{ field: 'phone', from: '', to: '111' }]);
  });
});

describe('duplicates and protected accounts', () => {
  const jose = user('José', { lastName: 'Pérez López' });

  it.each<[string, UserImportEntry[], string[]]>([
    ['an existing name, ignoring accents and case', [created({ firstName: 'jose', lastName: 'PEREZ', secondLastName: 'lopez' })], ['duplicateUser']],
    ['the same new person twice', [created(), created({}, { line: 10 })], ['duplicateInFile']],
    ['the same ID twice', [edit(jose, {}), edit(jose, {}, { line: 4 })], ['duplicateId']],
    ['an ID from elsewhere', [edit(user('Ajeno'), {})], ['unknownId']],
    ['a password for an existing person', [edit(jose, {}, { password: 'secreta1' })], ['passwordExisting']],
    ['a new person marked for deletion', [created({ status: 'delete' })], ['deleteNew']],
    ['a new person without password or gender', [created({ gender: '' }, { password: undefined })], ['required', 'passwordShort']],
  ])('rejects %s', (_name, entries, expected) => expect(codes(entries, [jose])).toEqual(expected));

  it('rejects a rename that matches another person', () => {
    expect(codes([edit(user('Luis'), { firstName: 'José', lastName: 'Perez Lopez' })], [jose, user('Luis')])).toEqual(['duplicateUser']);
  });

  it('warns about a similar name without blocking it', () => {
    const [planned] = plan([created({ firstName: 'José', lastName: 'Pérez' })], [jose]);
    expect(planned.item).toMatchObject({ errors: [], similarTo: 'José Pérez López' });
  });

  it('does not touch system accounts nor lets admins lock themselves out', () => {
    const root = user('Root', {}, true);
    const admin = { ...user('admin', { role: 'admin' }) };
    expect(codes([edit(root, { status: 'delete' })], [root])).toEqual(['protectedAccount']);
    expect(codes([edit(admin, { status: 'delete' })], [admin])).toEqual(['ownAccount']);
    expect(codes([edit(admin, { status: 'inactive' })], [admin])).toEqual(['ownAccount']);
    expect(codes([edit(admin, { role: 'user' })], [admin])).toEqual(['ownAccount']);
    expect(codes([edit(admin, { phone: '1' })], [admin])).toEqual([]);
  });
});

describe('functions and participation', () => {
  const lead = ['encargado:limpieza'];

  it('applies whoever frees a position or seat before whoever takes it', () => {
    const before = user('Antes', { functions: lead });
    const after = user('Despues');
    const gone = user('Fuera');
    const planned = plan(
      [created(), edit(after, { functions: lead }), edit(before, { functions: [] }), edit(gone, { status: 'inactive' })],
      [before, after, gone],
    );
    expect(planned.map(({ item }) => item.name.split(' ')[0])).toEqual(['Fuera', 'Antes', 'Despues', 'Nuevo']);
    expect(planned.flatMap(({ item }) => item.errors)).toEqual([]);
    expect(countSeats(planned, [before, after, gone])).toEqual({ active: 3, after: 3 });
  });

  it('rejects a position held by someone else, but not by inactive people', () => {
    const holder = user('Actual', { functions: lead });
    expect(plan([edit(user('Otro'), { functions: lead })], [holder, user('Otro')])[0].item.errors)
      .toEqual([{ code: 'functionTaken', field: 'functions', value: 'Actual Ruiz' }]);
    expect(codes([created({ functions: lead })], [user('Actual', { functions: lead, status: 'inactive' })])).toEqual([]);
  });

  it('explains that a direct swap needs two uploads', () => {
    const one = user('Uno', { functions: lead });
    const two = user('Dos', { functions: ['encargado:discursos'] });
    expect(codes([edit(one, { functions: two.row.functions }), edit(two, { functions: lead })], [one, two]))
      .toEqual(['functionSwap', 'functionSwap']);
  });

  it.each<[string, Partial<UserImportRow>, string[]]>([
    ['coordinator without admin role', { functions: ['coordinador:'] }, ['adminElderRequired']],
    ['coordinator and secretary', { functions: ['coordinador:', 'secretario:'], role: 'admin', appointment: 'elder' }, ['coordinatorSecretary']],
    ['participation without a frequency', { participation: ['microphone'] }, ['limitRequired']],
    ['a part reserved for appointed men', { meetingParts: ['treasures'] }, ['partRequiresAppointment']],
    ['a valid elder', { functions: ['coordinador:'], role: 'admin', appointment: 'elder', meetingParts: ['treasures'] }, []],
  ])('validates %s', (_name, values, expected) => expect(codes([created(values)])).toEqual(expected));

  it('does not let a frequency be erased', () => {
    const luis = user('Luis', { monthlyLimit: 4 });
    expect(codes([edit(luis, { monthlyLimit: null })], [luis])).toEqual(['limitRequired']);
  });
});

describe('profile conversion', () => {
  const profile = {
    displayName: 'Juan Carlos Pérez', firstName: 'Juan', middleName: 'Carlos', lastName: 'Pérez', isActive: true, role: 'user',
    privileges: { isElder: true }, participation: { roles: ['microphone', 'chairman'], monthlyLimit: 5, chairmanOnly: 'weekend', once: true, exhausted: true },
    serviceAssignments: [{ position: 'auxiliar', department: 'limpieza', label: 'x' }],
  };

  it('reads a profile and writes back an equivalent participation', () => {
    const current = toImportRow(profile);
    expect(current).toMatchObject({
      middleName: 'Carlos', appointment: 'elder', functions: ['auxiliar:limpieza'], monthlyLimit: 5, once: true,
      participation: ['chairmanWeekend', 'microphone'],
    });
    expect(toUpdateData({ ...current, monthlyLimit: 2 }, ['monthlyLimit'], profile)).toEqual({
      participation: { roles: ['chairman', 'microphone'], monthlyLimit: 2, chairmanOnly: 'weekend', once: true, exhausted: true },
    });
  });

  it('uses the visible name when separate names are outdated, and legacy positions', () => {
    expect(toImportRow({ ...profile, displayName: 'Pedro Gómez Díaz', serviceAssignments: [], department: 'Encargado de Limpieza' }))
      .toMatchObject({ firstName: 'Pedro', middleName: '', lastName: 'Gómez Díaz', functions: ['encargado:limpieza'] });
  });

  it('keeps each monthly limit separate and sends only the edited one', () => {
    const current = toImportRow({ ...profile, monthlyLimits: { outgoingTalks: 2 } });
    expect(current).toMatchObject({ monthlyLimit: 5, outgoingTalksLimit: 2, meetingPartsLimit: 31 });
    expect(toUpdateData({ ...current, meetingPartsLimit: 3 }, ['meetingPartsLimit'], profile)).toEqual({ monthlyLimits: { meetingParts: 3 } });
    expect(toUpdateData({ ...current, outgoingTalksLimit: 31 }, ['outgoingTalksLimit'], profile)).toEqual({ monthlyLimits: { outgoingTalks: 31 } });
  });

  it('stores no limit for new people left at always', () => {
    expect(toCreateData(created(), 'c')).not.toHaveProperty('monthlyLimits');
    expect(toCreateData(created({ outgoingTalksLimit: 1 }), 'c')).toMatchObject({ monthlyLimits: { outgoingTalks: 1 } });
  });

  it('omits the participation profile when it was left empty', () => {
    expect(toCreateData(created(), 'c')).not.toHaveProperty('participation');
  });
});

describe('payload', () => {
  it('accepts valid entries and collapses spaces', () => {
    const [entry] = parseImportEntries([{ ...created({ firstName: '  Ana   María ' }), extra: 1 }]);
    expect(entry.row.firstName).toBe('Ana María');
    expect(entry).not.toHaveProperty('extra');
  });

  it.each([
    [undefined], [[]], [[{ line: 1 }]], [[created({ role: 'root' as never })]], [[created({ monthlyLimit: 40 })]], [[created({ outgoingTalksLimit: 0 })]], [[created({ meetingPartsLimit: null as never })]],
    [[created({ functions: ['encargado:'] })]], [[created({ functions: ['coordinador:limpieza'] })]],
    [[created({}, { uid: 'a/b' })]], [Array.from({ length: 1001 }, () => created())],
  ])('rejects malformed data %#', (data) => expect(() => parseImportEntries(data)).toThrow('La plantilla de usuarios no es válida'));
});
