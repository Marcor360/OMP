import type { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { Timestamp } from 'firebase-admin/firestore';

import { adminDb } from '../config/firebaseAdmin.js';
import { processPendingExpoPushDispatches } from '../modules/notifications/processPendingExpoPushDispatches.js';
import { processPendingExpoPushReceipts } from '../modules/notifications/processExpoPushReceipts.js';
import { sendExpoPushOnNotificationCreated } from '../modules/notifications/sendExpoPushOnNotificationCreated.js';
import { MAX_DURABLE_PUSH_ATTEMPTS } from '../modules/notifications/push-dispatch.helpers.js';

// Sustituye a Expo: ninguna prueba envía avisos reales.
const mockSend = jest.fn<Promise<ExpoPushTicket[]>, [ExpoPushMessage[]]>();
const mockReceipts = jest.fn<Promise<Record<string, unknown>>, [string[]]>();
jest.mock('expo-server-sdk', () => ({
  Expo: { isExpoPushToken: (token: string) => token.startsWith('ExpoPushToken[') },
}));
jest.mock('../modules/notifications/expo-push-client.js', () => ({
  expoPushSecrets: () => [],
  getExpoClient: () => ({
    chunkPushNotifications: (messages: ExpoPushMessage[]) => [messages],
    chunkPushNotificationReceiptIds: (ids: string[]) => (ids.length ? [ids] : []),
    sendPushNotificationsAsync: (messages: ExpoPushMessage[]) => mockSend(messages),
    getPushNotificationReceiptsAsync: (ids: string[]) => mockReceipts(ids),
  }),
}));

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
const PERMANENT = { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } } as const;
const TRANSIENT = { status: 'error', message: 'later', details: { error: 'ProviderError' } } as const;

describeEmulator('push delivery pipeline', () => {
  let sequence = 0;
  let congregationId: string;
  let uid: string;
  const user = () => adminDb.doc(`users/${uid}`);
  const notification = () => adminDb.doc(`congregations/${congregationId}/notifications/n1`);
  const tokenOf = (device: string) => `ExpoPushToken[${uid}-${device}]`;
  const dispatchStatus = async (device: string) =>
    (await notification().collection('pushDispatches').doc(device).get()).get('status');

  const addDevice = (device: string, data: object = {}) => user().collection('pushTokens').doc(device).set({
    token: tokenOf(device), isActive: true, congregationId, locale: 'es', ...data,
  });
  const deliver = async () => {
    const snapshot = await notification().get();
    await sendExpoPushOnNotificationCreated.run({
      params: { congregationId, notificationId: 'n1' }, data: snapshot,
    } as unknown as Parameters<typeof sendExpoPushOnNotificationCreated.run>[0]);
  };
  const runWorker = async (worker: typeof processPendingExpoPushDispatches, group: string, field: string) => {
    const pending = await notification().collection(group).where('status', '==', 'pending').get();
    await Promise.all(pending.docs.map((doc) => doc.ref.update({ [field]: Timestamp.fromMillis(0) })));
    await worker.run({} as Parameters<typeof worker.run>[0]);
  };
  const retryDispatches = () => runWorker(processPendingExpoPushDispatches, 'pushDispatches', 'nextAttemptAt');
  const checkReceipts = () => runWorker(processPendingExpoPushReceipts, 'pushReceipts', 'nextCheckAt');
  const recipients = () => mockSend.mock.calls.flatMap(([messages]) => messages.map(({ to }) => to)).sort();

  beforeEach(async () => {
    sequence += 1;
    congregationId = `push-${Date.now()}-${sequence}`;
    uid = `${congregationId}-user`;
    let ticket = 0;
    mockSend.mockReset().mockImplementation(async (messages) =>
      messages.map(() => ({ status: 'ok', id: `${congregationId}-ticket-${ticket += 1}` })));
    mockReceipts.mockReset().mockResolvedValue({});
    await user().set({ isActive: true, congregationId });
    await notification().set({
      userId: uid, userIds: [uid], congregationId, type: 'assignment', title: 'Título privado', body: 'Detalle privado',
      data: { url: '/(protected)/events/e1', internalNote: 'no debe salir' },
    });
  }, 30_000);

  afterEach(async () => {
    await Promise.all([adminDb.recursiveDelete(user()), adminDb.recursiveDelete(adminDb.doc(`congregations/${congregationId}`))]);
  }, 30_000);

  it('sends one generic message to each active device of the congregation', async () => {
    await Promise.all([
      addDevice('phone'), addDevice('tablet', { locale: 'en' }),
      addDevice('signed-out', { isActive: false }), addDevice('old-congregation', { congregationId: 'other' }),
    ]);
    await deliver();

    expect(recipients()).toEqual([tokenOf('phone'), tokenOf('tablet')].sort());
    const messages = mockSend.mock.calls.flatMap(([batch]) => batch);
    expect(JSON.stringify(messages)).not.toMatch(/privado|no debe salir/);
    messages.forEach(({ data }) => expect(data).toEqual({
      url: '/(protected)/events/e1', type: 'assignment', congregationId, notificationId: 'n1',
    }));
    expect((await notification().collection('pushReceipts').get()).docs.map((doc) => doc.get('status'))).toEqual(['pending', 'pending']);
  }, 30_000);

  it('does not repeat a push when the event is delivered twice', async () => {
    await addDevice('phone');
    await deliver();
    await deliver();
    expect(mockSend).toHaveBeenCalledTimes(1);
  }, 30_000);

  it('turns off only the device that Expo no longer recognizes', async () => {
    await Promise.all([addDevice('phone'), addDevice('gone')]);
    mockSend.mockImplementation(async (messages) => messages.map(({ to }) =>
      to === tokenOf('gone') ? PERMANENT : { status: 'ok', id: `${congregationId}-ok` }));
    await deliver();

    expect((await user().collection('pushTokens').doc('gone').get()).get('isActive')).toBe(false);
    expect((await user().collection('pushTokens').doc('phone').get()).get('isActive')).toBe(true);
    expect(await dispatchStatus('gone')).toBe('permanent_error');
    expect(await dispatchStatus('phone')).toBe('sent');
  }, 30_000);

  it('retries a failed request with the same content', async () => {
    await addDevice('phone');
    mockSend.mockResolvedValueOnce([TRANSIENT]);
    await deliver();
    expect(await dispatchStatus('phone')).toBe('pending');
    await retryDispatches();

    const [[first], [second]] = mockSend.mock.calls;
    expect(second).toEqual(first);
    expect(await dispatchStatus('phone')).toBe('sent');
  }, 30_000);

  it.each<[string, () => Promise<unknown>]>([
    ['signed out', () => user().collection('pushTokens').doc('phone').delete()],
    ['was deactivated', () => user().update({ isActive: false })],
    ['moved to another congregation', () => user().update({ congregationId: 'other' })],
    ['was deleted', () => user().delete()],
  ])('does not retry a push for a person who %s', async (_case, change) => {
    await addDevice('phone');
    mockSend.mockResolvedValueOnce([TRANSIENT]);
    await deliver();
    await change();
    await retryDispatches();

    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(await dispatchStatus('phone')).toBe('permanent_error');
  }, 30_000);

  it('records the receipt of the provider apart from the ticket', async () => {
    await addDevice('phone');
    await deliver();
    mockReceipts.mockImplementation(async (ids) => Object.fromEntries(ids.map((id) => [id, { status: 'ok' }])));
    await checkReceipts();
    expect((await notification().collection('pushReceipts').get()).docs.map((doc) => doc.get('status'))).toEqual(['accepted']);
    expect(mockSend).toHaveBeenCalledTimes(1);
  }, 30_000);

  it('stops resending when the provider keeps failing', async () => {
    await addDevice('phone');
    await deliver();
    mockReceipts.mockImplementation(async (ids) => Object.fromEntries(ids.map((id) => [id, TRANSIENT])));
    for (let round = 0; round < MAX_DURABLE_PUSH_ATTEMPTS + 2; round += 1) {
      await checkReceipts();
      await retryDispatches();
    }
    expect(mockSend).toHaveBeenCalledTimes(MAX_DURABLE_PUSH_ATTEMPTS);
    expect(await dispatchStatus('phone')).toBe('exhausted');
  }, 60_000);
});
