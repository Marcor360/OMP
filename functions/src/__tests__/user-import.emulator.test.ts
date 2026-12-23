import { randomUUID } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';

import type { UserImportEntry, UserImportPreview, UserImportResult, UserImportRow, UserImportTemplate } from '../shared/user-import.js';
import { applyUserImportByAdmin, getUserImportTemplateByAdmin, previewUserImportByAdmin } from '../users/user-import/handlers.js';

const mockAccounts = new Map<string, { uid: string; email?: string; disabled?: boolean; password?: string }>();
const mockNotFound = () => Object.assign(new Error('not found'), { code: 'auth/user-not-found' });
const mockAccount = (uid: string) => {
  const account = mockAccounts.get(uid);
  if (!account) throw mockNotFound();
  return account;
};
jest.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    getUser: async (uid: string) => mockAccount(uid),
    getUserByEmail: async (email: string) => {
      const found = [...mockAccounts.values()].find((account) => account.email === email);
      if (!found) throw mockNotFound();
      return found;
    },
    createUser: async (data: { email: string }) => {
      const account = { ...data, uid: `new-${mockAccounts.size}-${Date.now()}` };
      mockAccounts.set(account.uid, account);
      return account;
    },
    updateUser: async (uid: string, data: object) => Object.assign(mockAccount(uid), data),
    deleteUser: async (uid: string) => { mockAccount(uid); mockAccounts.delete(uid); },
    revokeRefreshTokens: async () => undefined,
  }),
}));

jest.setTimeout(30_000);
const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

describeEmulator('bulk user import', () => {
  const db = getFirestore();
  const users = db.collection('users');
  let congregationId: string;
  const id = (name: string) => `${congregationId}-${name}`;
  const congregation = () => db.collection('congregations').doc(congregationId);

  const call = <T>(callable: unknown, data: Record<string, unknown> = {}, caller = 'admin'): Promise<T> =>
    (callable as { run: (request: unknown) => Promise<T> }).run({ data, auth: { uid: id(caller), token: {} } });
  const template = async (): Promise<Map<string, UserImportRow>> =>
    new Map((await call<UserImportTemplate>(getUserImportTemplateByAdmin)).users.map(({ uid, row }) => [uid, row]));
  const preview = (entries: UserImportEntry[]) => call<UserImportPreview>(previewUserImportByAdmin, { entries });
  const apply = async (entries: UserImportEntry[], confirmDeletes = false) =>
    (await call<{ results: UserImportResult[] }>(applyUserImportByAdmin, { entries, confirmDeletes })).results;
  const edited = async (name: string, values: Partial<UserImportRow>, line = 3): Promise<UserImportEntry> => {
    const base = (await template()).get(id(name)) as UserImportRow;
    return { line, uid: id(name), base, row: { ...base, ...values } };
  };
  const created = (values: Partial<UserImportRow> = {}): UserImportEntry => ({
    line: 20, password: 'secreta1', row: {
      status: 'active', firstName: 'Marta', middleName: 'Elena', lastName: 'Solís', secondLastName: 'Vega', phone: '5550001',
      gender: 'femenino', role: 'user', appointment: 'none', pioneer: 'regular', functions: [], monthlyLimit: 5, once: false,
      participation: ['cleaning'], outgoingTalksLimit: 31, meetingPartsLimit: 2, meetingParts: ['ministry'], ...values,
    },
  });

  beforeEach(async () => {
    congregationId = `import-${randomUUID()}`;
    const people: Record<string, Record<string, unknown>> = {
      admin: { role: 'admin' },
      luis: { firstName: 'Luis', middleName: 'Alberto', lastName: 'Mora', displayName: 'Luis Alberto Mora', phone: '1', monthlyLimits: { outgoingTalks: 1 } },
      lead: { role: 'supervisor', serviceAssignments: [{ position: 'encargado', department: 'limpieza', label: 'Encargado de Limpieza' }] },
      root: { role: 'admin', isPrimaryAdmin: true },
      manager: { role: 'supervisor', permissions: { usuarios: { manage: true, create: true, edit: true } } },
    };
    await congregation().set({ name: 'Import', isActive: true, status: 'active', activeUsersLimit: 100 });
    await Promise.all(Object.entries(people).map(([name, data]) => {
      mockAccounts.set(id(name), { uid: id(name) });
      return users.doc(id(name)).set({ congregationId, isActive: true, role: 'user', displayName: `${name} Persona`, ...data });
    }));
  });

  it('only lets administrators use it and leaves out system accounts', async () => {
    for (const callable of [getUserImportTemplateByAdmin, previewUserImportByAdmin, applyUserImportByAdmin]) {
      await expect(call(callable, { entries: [created()] }, 'manager')).rejects.toMatchObject({ code: 'permission-denied' });
    }
    expect([...(await template()).keys()].sort()).toEqual([id('admin'), id('lead'), id('luis'), id('manager')].sort());
  });

  it('previews without writing', async () => {
    const result = await preview([created(), await edited('luis', { phone: '2' }), await edited('lead', {})]);
    expect(result.items.map(({ action }) => action)).toEqual(['update', 'create', 'unchanged']);
    expect(result.seats).toEqual({ active: 5, after: 6, limit: 100 });
    expect((await users.where('congregationId', '==', congregationId).get()).size).toBe(5);
    expect((await users.doc(id('luis')).get()).get('phone')).toBe('1');
  });

  it('creates a person once, even when the same block is sent again', async () => {
    const [first] = await apply([created()]);
    expect(first).toMatchObject({ ok: true, action: 'create', email: expect.stringContaining('@') });
    const stored = (await users.where('email', '==', first.email).get()).docs[0].data();
    expect(stored).toMatchObject({
      congregationId, displayName: 'Marta Elena Solís Vega', secondLastName: 'Vega', isActive: true, createdBy: id('admin'),
      participation: { roles: ['cleaning'], monthlyLimit: 5 }, monthlyLimits: { meetingParts: 2 }, meetingParts: ['ministry'], privileges: { isRegularPioneer: true },
    });
    expect(await apply([created()])).toEqual([
      expect.objectContaining({ ok: false, errors: [expect.objectContaining({ code: 'duplicateUser' })] }),
    ]);
  });

  it('does not duplicate people when two uploads run at the same time', async () => {
    const outcomes = await Promise.allSettled([apply([created()]), apply([created()])]);
    expect(outcomes.length).toBe(2);
    expect((await users.where('congregationId', '==', congregationId).get()).size).toBe(6);
  });

  it('updates only what changed and moves a position between people', async () => {
    const results = await apply([
      await edited('luis', { secondLastName: 'Díaz', functions: ['encargado:limpieza'], monthlyLimit: 3, participation: ['speaker'], meetingPartsLimit: 4 }),
      await edited('lead', { functions: [], status: 'inactive' }, 4),
    ]);
    expect(results.map(({ ok }) => ok)).toEqual([true, true]);
    expect((await users.doc(id('luis')).get()).data()).toMatchObject({
      displayName: 'Luis Alberto Mora Díaz', middleName: 'Alberto', secondLastName: 'Díaz', phone: '1',
      serviceAssignmentKeys: ['encargado:limpieza'], participation: { roles: ['speaker'], monthlyLimit: 3 }, monthlyLimits: { outgoingTalks: 1, meetingParts: 4 },
    });
    expect((await users.doc(id('lead')).get()).data()).toMatchObject({ isActive: false, status: 'inactive', role: 'supervisor' });
    expect(mockAccounts.get(id('lead'))?.disabled).toBe(true);
    const logs = await congregation().collection('changeLogs').get();
    expect(logs.docs[0].data()).toMatchObject({ action: 'users_imported', updated: 2, created: 0, deleted: 0, performedBy: id('admin') });
  });

  it('deletes only with confirmation and without active assignments', async () => {
    const entry = await edited('luis', { status: 'delete' });
    expect(await apply([entry])).toEqual([expect.objectContaining({ ok: false, errors: [{ code: 'deleteNotConfirmed', field: 'status' }] })]);

    const group = congregation().collection('cleaningGroups').doc('g');
    await group.set({ memberIds: [id('luis')], isActive: true });
    expect(await apply([entry], true)).toEqual([expect.objectContaining({ ok: false, message: expect.stringContaining('referencias activas') })]);

    await group.delete();
    expect(await apply([entry], true)).toEqual([expect.objectContaining({ ok: true, action: 'delete' })]);
    expect((await users.doc(id('luis')).get()).exists).toBe(false);
  });

  it('rejects people from another congregation and honors the plan limit', async () => {
    const foreign = users.doc(id('foreign'));
    await foreign.set({ congregationId: 'other', isActive: true, displayName: 'Ajena' });
    const entry = { ...(await edited('luis', { phone: '9' })), uid: foreign.id };
    expect((await apply([entry]))[0].errors).toEqual([{ code: 'unknownId', field: 'uid' }]);
    expect((await foreign.get()).get('phone')).toBeUndefined();
    await foreign.delete();

    await db.runTransaction(async (transaction) => {
      for (let index = 0; index < 95; index += 1) {
        transaction.set(users.doc(id(`extra-${index}`)), { congregationId, isActive: true, displayName: `Extra ${index}` });
      }
    });
    expect((await preview([created()])).seats).toEqual({ active: 100, after: 101, limit: 100 });
    expect(await apply([created()])).toEqual([expect.objectContaining({ ok: false, message: expect.stringContaining('100 usuarios activos') })]);
  });

  it('releases the lock and rejects a block while another one runs', async () => {
    const lock = congregation().collection('private').doc('userImport');
    await apply([created()]);
    expect((await lock.get()).exists).toBe(false);
    await lock.set({ leaseId: 'other', expiresAt: Date.now() + 60_000 });
    await expect(apply([created({ firstName: 'Otra' })])).rejects.toMatchObject({ code: 'aborted' });
    await lock.set({ leaseId: 'crashed', expiresAt: Date.now() - 1 });
    await expect(apply([created({ firstName: 'Otra', middleName: 'Vez' })])).resolves.toEqual([expect.objectContaining({ ok: true })]);
  });
});
