import { getDocs } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { firestoreUserRepository } from '@/src/services/repositories/firestore/firestore-user-repository';

jest.mock('firebase/firestore', () => ({
  documentId: jest.fn(),
  getDocs: jest.fn(),
  limit: jest.fn(),
  onSnapshot: jest.fn(),
  orderBy: jest.fn(),
  query: jest.fn(),
  startAfter: jest.fn(),
  where: jest.fn(),
}));
jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('@/src/lib/firebase/app', () => ({ functions: {} }));
jest.mock('@/src/lib/firebase/refs', () => ({ userDocRef: jest.fn(), usersCollectionRef: jest.fn() }));
jest.mock('@/src/services/repositories/firestore-cache-first', () => ({ getDocumentCacheFirst: jest.fn() }));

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
