jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('@/src/services/repositories/firestore/firestore-tour-progress-repository', () => ({}));

import { completeStep, emptyTourProgress } from '@/src/features/guided-tour/model/tour-progress';
import {
  createTourProgressStore, getTourStorageKey, REFRESH_INTERVAL_MS, SYNC_DELAY_MS, SYNC_TIMEOUT_MS,
} from '@/src/features/guided-tour/services/tour-progress-store';
import type { TourProgressRepository } from '@/src/services/repositories/ports/tour-progress-repository.port';

import { buildTour } from './tour-fixtures';

const tour = buildTour();
const see = (stepId: string, now = 1) => (progress: ReturnType<typeof emptyTourProgress>) =>
  completeStep(progress, tour, stepId, [tour], now);

function createAccount(initial: unknown = null) {
  let stored = initial;
  const repository = {
    read: jest.fn(async () => stored),
    merge: jest.fn(async (_uid: string, combine: (value: unknown) => object) => {
      stored = JSON.parse(JSON.stringify(combine(stored)));
      return stored;
    }),
  };
  return { repository: repository as unknown as TourProgressRepository & typeof repository, read: () => stored };
}

function createStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: jest.fn(async (key: string) => values.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { values.set(key, value); }),
  };
}

const createStore = (account = createAccount(), storage = createStorage(), uid = 'user-1') =>
  createTourProgressStore(uid, account.repository, storage);

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('groups several steps in a single write', async () => {
  const account = createAccount();
  const store = createStore(account);
  await store.load();
  ['a', 'b', 'c'].forEach((id) => store.update(see(id)));
  expect(store.getSnapshot().hasPendingChanges).toBe(true);
  await jest.advanceTimersByTimeAsync(SYNC_DELAY_MS);
  expect(account.repository.merge).toHaveBeenCalledTimes(1);
  expect(store.getSnapshot().hasPendingChanges).toBe(false);
});

it('does not write when there is nothing new', async () => {
  const account = createAccount();
  const store = createStore(account);
  await store.load();
  await store.flush();
  expect(account.repository.read).toHaveBeenCalledTimes(1);
  expect(account.repository.merge).not.toHaveBeenCalled();
});

it('continues on another device and joins simultaneous progress', async () => {
  const account = createAccount();
  const phone = createStore(account);
  const web = createStore(account);
  await Promise.all([phone.load(), web.load()]);
  phone.update(see('a', 1));
  web.update(see('b', 2));
  await Promise.all([phone.flush(), web.flush()]);

  const tablet = createStore(account);
  await tablet.load();
  expect(tablet.getSnapshot().progress.tours.intro.seen).toEqual({ a: 1, b: 1 });
});

it('works offline and sends the pending progress after a restart', async () => {
  const account = createAccount();
  const storage = createStorage();
  account.repository.read.mockRejectedValueOnce(new Error('offline'));
  account.repository.merge.mockRejectedValueOnce(new Error('offline'));
  const offline = createStore(account, storage);
  await offline.load();
  expect(offline.getSnapshot()).toMatchObject({ isLoaded: true, isAccountChecked: false });
  offline.update(see('a'));
  await offline.flush();
  expect(offline.getSnapshot().hasPendingChanges).toBe(true);
  expect(account.read()).toBeNull();

  const restarted = createStore(account, storage);
  await restarted.load();
  expect(restarted.getSnapshot()).toMatchObject({ isAccountChecked: true, hasPendingChanges: false });
  expect(account.read()).toMatchObject({ tours: { intro: { seen: { a: 1 } } } });
});

it('keeps what was seen while a save was in flight', async () => {
  const account = createAccount();
  const store = createStore(account);
  await store.load();
  let release: () => void = () => undefined;
  account.repository.merge.mockImplementationOnce(async (_uid, combine) => {
    const merged = combine(null);
    await new Promise<void>((resolve) => { release = resolve; });
    return merged;
  });
  store.update(see('a'));
  const saving = store.flush();
  await jest.advanceTimersByTimeAsync(0);
  store.update(see('b'));
  release();
  await saving;
  expect(store.getSnapshot().hasPendingChanges).toBe(true);
  await store.flush();
  expect(store.getSnapshot().hasPendingChanges).toBe(false);
  expect(store.getSnapshot().progress.tours.intro.seen).toEqual({ a: 1, b: 1 });
});

it('gives up on a hung request and keeps the change pending', async () => {
  const account = createAccount();
  const store = createStore(account);
  await store.load();
  account.repository.merge.mockImplementationOnce(() => new Promise(() => undefined));
  store.update(see('a'));
  const saving = store.flush();
  await jest.advanceTimersByTimeAsync(SYNC_TIMEOUT_MS);
  await saving;
  expect(store.getSnapshot().hasPendingChanges).toBe(true);
});

it('survives damaged or unavailable storage', async () => {
  const storage = createStorage();
  storage.values.set(getTourStorageKey('user-1'), '{roto');
  storage.setItem.mockRejectedValue(new Error('full'));
  const store = createStore(createAccount(), storage);
  await store.load();
  store.update(see('a'));
  await store.flush();
  expect(store.getSnapshot().progress.tours.intro.seen).toEqual({ a: 1 });
});

it('keeps each account separate on the same device', async () => {
  const storage = createStorage();
  const first = createStore(createAccount(), storage, 'user-1');
  await first.load();
  first.update(see('a'));
  await first.flush();
  const second = createStore(createAccount(), storage, 'user-2');
  await second.load();
  expect(second.getSnapshot().progress).toEqual(emptyTourProgress());
});

it('limits rereads when returning to the learning center', async () => {
  const account = createAccount();
  const store = createStore(account);
  await store.load();
  await store.refresh();
  expect(account.repository.read).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
  await store.refresh();
  expect(account.repository.read).toHaveBeenCalledTimes(2);
});

it('checks the account again when the connection returns, and only until it answers', async () => {
  const account = createAccount();
  account.repository.read.mockRejectedValueOnce(new Error('offline'));
  const store = createStore(account);
  await store.load();
  expect(store.getSnapshot().isAccountChecked).toBe(false);
  await store.retry();
  expect(store.getSnapshot().isAccountChecked).toBe(true);
  await store.retry();
  expect(account.repository.read).toHaveBeenCalledTimes(2);
});
