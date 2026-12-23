import type {
  Unsubscribe,
  UserRepository,
} from '@/src/services/repositories/ports/user-repository.port';
import {
  __resetUserRepositoryForTests,
  __setUserRepositoryForTests,
  getCurrentUserProfile,
  subscribeToUser,
  updateOwnPhone,
} from '@/src/services/users/users-service';
import type { AppUser } from '@/src/types/user';

jest.mock('@/src/services/repositories/firestore/firestore-user-repository', () => ({
  firestoreUserRepository: {
    getById: async () => null,
    getAllByCongregation: async () => [],
    getActiveByCongregation: async () => [],
    getPageByCongregation: async () => ({ users: [], cursor: null, hasMore: false, total: 0 }),
    subscribeToUser: () => () => undefined,
  },
}));

const makeUser = (overrides: Partial<AppUser> = {}): AppUser => ({
  uid: 'user-1',
  email: 'user@example.com',
  displayName: 'User One',
  role: 'user',
  congregationId: 'cong-1',
  isActive: true,
  status: 'active',
  isElder: false,
  isMinisterialServant: false,
  ...overrides,
});

class FakeUserRepository implements UserRepository {
  public getByIdCalls: { uid: string; options?: { forceServer?: boolean; maxAgeMs?: number } }[] = [];
  public userById: AppUser | null = makeUser();
  public subscribedUser: AppUser | null = null;

  async getById(
    uid: string,
    options?: { forceServer?: boolean; maxAgeMs?: number }
  ): Promise<AppUser | null> {
    this.getByIdCalls.push({ uid, options });
    return this.userById;
  }

  async getAllByCongregation(): Promise<AppUser[]> {
    return [];
  }

  async getActiveByCongregation(): Promise<AppUser[]> {
    return [];
  }

  async getPageByCongregation() {
    return { users: [], cursor: null, hasMore: false, total: 0 };
  }

  updateOwnPhone = jest.fn(async (_uid: string, _phone: string | null) => undefined);

  subscribeToUser(
    uid: string,
    callback: (user: AppUser | null) => void
  ): Unsubscribe {
    callback(this.subscribedUser);
    return () => undefined;
  }
}

describe('users-service repository port', () => {
  let repo: FakeUserRepository;

  beforeEach(() => {
    repo = new FakeUserRepository();
    __setUserRepositoryForTests(repo);
  });

  afterEach(() => {
    __resetUserRepositoryForTests();
  });

  it('getCurrentUserProfile delegates to getById', async () => {
    await getCurrentUserProfile('user-1', { forceServer: true });

    expect(repo.getByIdCalls).toHaveLength(1);
    expect(repo.getByIdCalls[0]).toMatchObject({
      uid: 'user-1',
      options: { forceServer: true },
    });
  });

  it('updateOwnPhone removes the phone when it is empty', async () => {
    await updateOwnPhone('user-1', '55 1234 5678');
    await updateOwnPhone('user-1', '');

    expect(repo.updateOwnPhone.mock.calls).toEqual([['user-1', '55 1234 5678'], ['user-1', null]]);
  });

  it('subscribeToUser delivers null when the repository emits null', () => {
    const callback = jest.fn<void, [AppUser | null]>();
    repo.subscribedUser = null;

    subscribeToUser('user-1', callback);

    expect(callback).toHaveBeenCalledWith(null);
  });
});
