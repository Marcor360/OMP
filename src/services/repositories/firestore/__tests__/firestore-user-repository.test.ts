import { getDocs, runTransaction } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { invalidateCacheEntry } from '@/src/services/repositories/firestore-cache-first';
import { getSessionCachedValue, setSessionCachedValue } from '@/src/services/repositories/session-cache';
import { firestoreUserRepository } from '@/src/services/repositories/firestore/firestore-user-repository';

jest.mock('firebase/firestore', () => ({
  deleteField: jest.fn(),
  documentId: jest.fn(),
  getDocs: jest.fn(),
  limit: jest.fn(),
  onSnapshot: jest.fn(),
  orderBy: jest.fn(),
  query: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(),
  startAfter: jest.fn(),
  where: jest.fn(),
}));
jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('@/src/lib/firebase/app', () => ({ functions: {} }));
jest.mock('@/src/lib/firebase/refs', () => ({ userDocRef: jest.fn(), usersCollectionRef: jest.fn() }));
jest.mock('@/src/services/repositories/firestore-cache-first', () => ({
  getDocumentCacheFirst: jest.fn(),
  invalidateCacheEntry: jest.fn(),
}));

const mockCallable = jest.fn();
const listActive = () => firestoreUserRepository.getActiveByCongregation('cong-1', { forceServer: true });

describe('firestoreUserRepository congregation list', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(httpsCallable).mockReturnValue(mockCallable as never);
  });

  it('accepts directory entries without an email and keeps people apart by uid', async () => {
    mockCallable.mockResolvedValue({
      data: {
        users: ['u1', 'u2'].map((uid) => ({
          uid, displayName: 'Ana Ruiz', congregationId: 'cong-1', isActive: true, privileges: { isElder: true },
        })),
      },
    });

    const users = await listActive();

    expect(users.map(({ uid, email, isElder }) => ({ uid, email, isElder }))).toEqual([
      { uid: 'u1', email: '', isElder: true },
      { uid: 'u2', email: '', isElder: true },
    ]);
    expect(getDocs).not.toHaveBeenCalled();
  });

  it('reports the original failure when rules reject the direct-read fallback', async () => {
    const unavailable = { code: 'functions/unavailable' };
    mockCallable.mockRejectedValue(unavailable);
    jest.mocked(getDocs).mockRejectedValue({ code: 'permission-denied' });

    await expect(listActive()).rejects.toBe(unavailable);
  });
});

describe('firestoreUserRepository.updateOwnPhone', () => {
  const LIST_KEY = 'query:users/congregation/cong-1/all';

  beforeEach(() => {
    jest.clearAllMocks();
    setSessionCachedValue(LIST_KEY, []);
  });

  it('drops the cached profile and lists, so an edit form does not restore the old phone', async () => {
    jest.mocked(runTransaction).mockResolvedValue(undefined);
    await firestoreUserRepository.updateOwnPhone('u1', '5512345678');

    expect(invalidateCacheEntry).toHaveBeenCalledWith('users/u1');
    expect(getSessionCachedValue(LIST_KEY)).toBeUndefined();
  });

  it('keeps the cache when the phone was not saved', async () => {
    const offline = { code: 'unavailable' };
    jest.mocked(runTransaction).mockRejectedValue(offline);

    await expect(firestoreUserRepository.updateOwnPhone('u1', null)).rejects.toBe(offline);
    expect(invalidateCacheEntry).not.toHaveBeenCalled();
    expect(getSessionCachedValue(LIST_KEY)).toEqual([]);
  });
});
