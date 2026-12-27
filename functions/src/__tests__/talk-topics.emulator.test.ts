import { randomUUID } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';

import { MAX_TALK_TOPICS, type TalkTopic } from '../shared/talk-topics.js';
import { deleteTalkTopicByManager, saveTalkTopicsByManager } from '../talk-topics.js';

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

describeEmulator('talk topics', () => {
  const db = getFirestore();
  const congregationId = `talk-topics-${randomUUID()}`;
  const congregation = db.collection('congregations').doc(congregationId);
  const catalog = congregation.collection('talkTopics').doc('catalog');
  const id = (name: string) => `${congregationId}-${name}`;
  const users = {
    admin: { role: 'admin' },
    speakers: { role: 'user', serviceAssignments: [{ position: 'encargado', department: 'discursos' }] },
    helper: { role: 'user', serviceAssignments: [{ position: 'auxiliar', department: 'discursos' }] },
    meetings: { role: 'supervisor', serviceAssignments: [{ position: 'encargado', department: 'reuniones' }] },
    foreign: { role: 'admin', congregationId: id('other') },
  };
  const invoke = (callable: unknown, user: keyof typeof users, data: object) =>
    (callable as { run: (request: unknown) => Promise<{ topics: TalkTopic[] }> })
      .run({ data: { congregationId, ...data }, auth: { uid: id(user), token: { uid: id(user) } } });
  const save = (user: keyof typeof users, ...topics: object[]) => invoke(saveTalkTopicsByManager, user, { topics });
  const storedTopics = async () => (await catalog.get()).get('topics');

  beforeAll(() => Promise.all(Object.entries(users).map(([name, data]) =>
    db.collection('users').doc(id(name)).set({ congregationId, isActive: true, displayName: name, ...data }))));
  beforeEach(() => congregation.set({ isActive: true, status: 'active' }));
  afterEach(() => db.recursiveDelete(congregation));
  afterAll(() => Promise.all(Object.keys(users).map((name) => db.collection('users').doc(id(name)).delete())));

  it('lets the talks manager add, edit and delete topics', async () => {
    const added = await save('speakers', { number: 2, title: '  Segundo   tema ' }, { number: 1, title: 'Primero' }, { title: 'Especial' });
    expect(added.topics.map(({ number, title }) => [number, title])).toEqual([[1, 'Primero'], [2, 'Segundo tema'], [null, 'Especial']]);
    expect((await catalog.get()).data()).toMatchObject({ congregationId, topics: added.topics, updatedBy: id('speakers') });

    const [first, second] = added.topics;
    const edited = await save('admin', { topicId: first.id, number: 9, title: 'Primero corregido' });
    expect(edited.topics.map(({ id: topicId, number }) => [topicId, number]).slice(0, 2)).toEqual([[second.id, 2], [first.id, 9]]);

    const { topics } = await invoke(deleteTalkTopicByManager, 'speakers', { topicId: second.id });
    expect(topics.map(({ title }) => title)).toEqual(['Primero corregido', 'Especial']);
    expect(await storedTopics()).toEqual(topics);
  });

  it('rejects people without the responsibility and other congregations', async () => {
    const { topics: [topic] } = await save('admin', { number: 1, title: 'Primero' });
    for (const user of ['helper', 'meetings', 'foreign'] as const) {
      await expect(save(user, { number: 2, title: 'Otro' })).rejects.toMatchObject({ code: 'permission-denied' });
      await expect(invoke(deleteTalkTopicByManager, user, { topicId: topic.id })).rejects.toMatchObject({ code: 'permission-denied' });
    }
    expect(await storedTopics()).toEqual([topic]);
  });

  it('saves nothing when one topic is invalid, repeated or unknown', async () => {
    const { topics } = await save('admin', { number: 1, title: 'Primero' });
    const valid = { number: 5, title: 'Quinto' };
    for (const [bad, code] of [
      [{ number: 6, title: ' ' }, 'invalid-argument'],
      [{ number: 6, title: 'x'.repeat(201) }, 'invalid-argument'],
      [{ number: 1.5, title: 'Decimal' }, 'invalid-argument'],
      [{ number: '6', title: 'Texto' }, 'invalid-argument'],
      [{ number: 1, title: 'Otro' }, 'already-exists'],
      [{ number: null, title: 'PRIMERO' }, 'already-exists'],
      [{ topicId: 'missing', number: 6, title: 'Sexto' }, 'not-found'],
    ] as const) {
      await expect(save('admin', valid, bad)).rejects.toMatchObject({ code });
    }
    await expect(save('admin')).rejects.toMatchObject({ code: 'invalid-argument' });
    await expect(invoke(deleteTalkTopicByManager, 'admin', { topicId: 'missing' })).rejects.toMatchObject({ code: 'not-found' });
    expect(await storedTopics()).toEqual(topics);
  });

  it('keeps both changes when two people save at once and respects the limit', async () => {
    await Promise.all([save('admin', { number: 1, title: 'Primero' }), save('speakers', { number: 2, title: 'Segundo' })]);
    expect(await storedTopics()).toHaveLength(2);
    const many = Array.from({ length: MAX_TALK_TOPICS - 1 }, (_, index) => ({ number: null, title: `Tema ${index}` }));
    await expect(save('admin', ...many)).rejects.toMatchObject({ code: 'failed-precondition' });
  });
});
