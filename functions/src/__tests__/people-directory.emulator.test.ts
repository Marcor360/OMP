import type { CallableRequest } from 'firebase-functions/v2/https';
import { listCleaningAssignableUsersPageByManager } from '../cleaning.js';
import { adminDb } from '../config/firebaseAdmin.js';
import { listUsersForCurrentCongregation, listUsersPageForCurrentCongregation } from '../users/list-handlers.js';

const suite = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

suite('people directory callables', () => {
  const congregationId = `directory-${Date.now()}`;
  const uid = (name: string) => `${congregationId}-${name}`;
  const requestAs = (name: string, data: unknown = {}) =>
    ({ auth: { uid: uid(name) }, data }) as unknown as CallableRequest;

  beforeAll(async () => {
    const seed = (name: string, data: Record<string, unknown>) =>
      adminDb.collection('users').doc(uid(name)).set({
        congregationId,
        isActive: true,
        email: `${name}@example.com`,
        phone: '555',
        displayName: name,
        role: 'user',
        ...data,
      });

    await Promise.all([
      adminDb.collection('congregations').doc(congregationId).set({ isActive: true }),
      seed('admin', { role: 'admin' }),
      seed('cleaner', { role: 'supervisor', permissions: { limpieza: { manage: true } } }),
      seed('plain', { role: 'supervisor' }),
      seed('unnamed', { displayName: '', firstName: 'Ana', lastName: 'Ruiz' }),
      seed('system', { isSystemUser: true }),
      seed('foreign', { congregationId: `${congregationId}-other` }),
    ]);
  });

  it('gives a module supervisor names without contact or permission data', async () => {
    const { users } = await listUsersForCurrentCongregation.run(requestAs('cleaner'));

    expect(users.map((user) => user.displayName).sort()).toEqual(['Ana Ruiz', 'admin', 'cleaner', 'plain']);
    users.forEach((user) => {
      expect(Object.keys(user).sort()).toEqual(['congregationId', 'displayName', 'isActive', 'uid']);
    });
  });

  it('keeps the full list for admins and the users screen closed to module supervisors', async () => {
    const { users } = await listUsersForCurrentCongregation.run(requestAs('admin'));
    expect(users.find((user) => user.uid === uid('plain'))).toMatchObject({ email: 'plain@example.com', phone: '555' });

    await expect(listUsersPageForCurrentCongregation.run(requestAs('cleaner')))
      .rejects.toMatchObject({ code: 'permission-denied' });
    await expect(listUsersForCurrentCongregation.run(requestAs('plain')))
      .rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('hides emails in the cleaning picker unless the requester can see full profiles', async () => {
    const emailsFor = async (name: string) => {
      const page = await listCleaningAssignableUsersPageByManager.run(requestAs(name, { congregationId }));
      return page.users.map((user) => user.email);
    };

    expect((await emailsFor('cleaner')).every((email) => email === '')).toBe(true);
    expect(await emailsFor('admin')).toContain('plain@example.com');
  });
});
