import { randomUUID } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { deleteAnnouncementByManager, sendAnnouncementByManager } from '../announcements.js';
import { ANNOUNCEMENT_LIMITS } from '../shared/announcements.js';

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

const invoke = (callable: unknown, uid: string | null, data: Record<string, unknown>) =>
  (callable as { run: (request: unknown) => Promise<unknown> }).run({ data, auth: uid ? { uid, token: { uid } } : undefined });

describeEmulator('congregation announcements', () => {
  const db = getFirestore();
  const congregationId = `announcements-${randomUUID()}`;
  const congregation = db.collection('congregations').doc(congregationId);
  const id = (name: string) => `${congregationId}-${name}`;
  const users: Record<string, Record<string, unknown>> = {
    admin: { role: 'admin' },
    sender: { role: 'user', permissions: { avisos: { create: true, edit: true } } },
    supervisor: { role: 'supervisor', permissions: { avisos: { view: true, create: true } } },
    member: { role: 'user' },
    muted: { role: 'user', announcementsNotifications: false },
    silent: { role: 'user', notificationsEnabled: false },
    inactive: { role: 'admin', isActive: false },
    foreigner: { role: 'admin', congregationId: id('other') },
  };
  const send = (name: string | null, extra: Record<string, unknown> = {}) => invoke(sendAnnouncementByManager, name && id(name), {
    title: '  Limpieza   general ', body: ' Sábado a las 9.\r\nTraer guantes. ', requestId: randomUUID(), ...extra,
  }) as Promise<{ announcementId: string; recipientCount: number }>;
  const notices = async () => (await congregation.collection('notifications').get()).docs;
  const announcements = async () => (await congregation.collection('announcements').get()).docs;

  beforeAll(() => Promise.all(Object.entries(users).map(([name, data]) =>
    db.collection('users').doc(id(name)).set({ congregationId, isActive: true, displayName: name, ...data }))));
  beforeEach(() => congregation.set({ isActive: true, status: 'active' }));
  afterEach(() => db.recursiveDelete(congregation));
  afterAll(() => Promise.all(Object.keys(users).map((name) => db.collection('users').doc(id(name)).delete())));

  it('reaches only active members of the congregation who want announcements', async () => {
    const { announcementId, recipientCount } = await send('admin');
    const sent = await notices();
    expect(recipientCount).toBe(3);
    expect(sent.map((notice) => notice.get('userId')).sort()).toEqual(['member', 'sender', 'supervisor'].map(id));
    expect(sent[0].data()).toMatchObject({
      type: 'announcement', announcementId, congregationId, title: 'Limpieza general',
      body: 'Sábado a las 9.\nTraer guantes.', isRead: false, sentBy: id('admin'), data: { url: '/(protected)/announcements' },
    });
    expect((await announcements())[0].data()).toMatchObject({
      congregationId, title: 'Limpieza general', recipientCount: 3, createdBy: id('admin'), createdByName: 'admin',
    });
  });

  it('is allowed by the notices permission, never by the supervisor role alone', async () => {
    await expect(send('sender')).resolves.toMatchObject({ recipientCount: 3 });
    for (const name of ['supervisor', 'member', 'inactive']) {
      await expect(send(name)).rejects.toMatchObject({ code: 'permission-denied' });
    }
    await expect(send(null)).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  it('ignores the congregation sent by the client', async () => {
    await expect(send('foreigner', { congregationId })).resolves.toMatchObject({ recipientCount: 0 });
    expect(await notices()).toHaveLength(0);
    await db.recursiveDelete(db.collection('congregations').doc(id('other')));
  });

  it('does not send twice when the same request is repeated, even at the same time', async () => {
    const requestId = randomUUID();
    const results = await Promise.all([send('admin', { requestId }), send('admin', { requestId })]);
    expect(results[0]).toEqual(results[1]);
    expect(await announcements()).toHaveLength(1);
    expect(await notices()).toHaveLength(3);
  });

  it('rejects empty, long and malformed announcements', async () => {
    for (const extra of [
      { title: ' ' }, { body: 5 }, { requestId: 'x' },
      { title: 'a'.repeat(ANNOUNCEMENT_LIMITS.title + 1) }, { body: 'a'.repeat(ANNOUNCEMENT_LIMITS.body + 1) },
    ]) await expect(send('admin', extra)).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(await notices()).toHaveLength(0);
  });

  it('stops at the daily maximum', async () => {
    const first = await send('admin');
    for (let sent = 1; sent < ANNOUNCEMENT_LIMITS.perDay; sent += 1) await send('admin');
    await invoke(deleteAnnouncementByManager, id('admin'), first);
    await expect(send('sender')).rejects.toMatchObject({ code: 'resource-exhausted' });

    const yesterday = Timestamp.fromMillis(Date.now() - 25 * 3_600_000);
    await congregation.collection('private').doc('announcementSends')
      .set({ sentAt: Array.from({ length: ANNOUNCEMENT_LIMITS.perDay }, () => yesterday) });
    await expect(send('sender')).resolves.toMatchObject({ recipientCount: 3 });
  });

  it('deletes the announcement with its notices and leaves the others', async () => {
    const [first, second] = [await send('admin'), await send('admin')];
    await expect(invoke(deleteAnnouncementByManager, id('member'), first)).rejects.toMatchObject({ code: 'permission-denied' });
    await invoke(deleteAnnouncementByManager, id('foreigner'), first);
    expect(await announcements()).toHaveLength(2);

    await invoke(deleteAnnouncementByManager, id('sender'), first);
    expect((await announcements()).map((doc) => doc.id)).toEqual([second.announcementId]);
    expect(new Set((await notices()).map((notice) => notice.get('announcementId')))).toEqual(new Set([second.announcementId]));
  });
});
