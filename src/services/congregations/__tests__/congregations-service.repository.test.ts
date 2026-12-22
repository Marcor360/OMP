import type { CongregationRepository } from '@/src/services/repositories/ports/congregation-repository.port';
import {
  __resetCongregationRepositoryForTests,
  __setCongregationRepositoryForTests,
  getCongregationAccessState,
  getCongregationPlanUsage,
} from '@/src/services/congregations/congregations-service';
import type { AppUser } from '@/src/types/user';

const mockGetActiveUsers = jest.fn<Promise<AppUser[]>, [string]>();
const mockGetDashboardSummary = jest.fn();

jest.mock('@/src/services/repositories/firestore/firestore-congregation-repository', () => ({
  firestoreCongregationRepository: {
    getEmailDomainData: async () => null,
    getDisplayNameData: async () => null,
    getBillingPlanData: async () => null,
    getPrivatePlanData: async () => null,
    getAccessData: async () => null,
    getSystemData: async () => null,
  },
}));

jest.mock('@/src/services/users/users-service', () => ({
  getActiveUsers: (congregationId: string) => mockGetActiveUsers(congregationId),
}));

jest.mock('@/src/services/repositories/dashboard-summary-repository', () => ({
  getDashboardSummary: (congregationId: string) => mockGetDashboardSummary(congregationId),
}));

const makeUser = (uid: string): AppUser => ({
  uid,
  email: `${uid}@example.com`,
  displayName: `User ${uid}`,
  role: 'user',
  congregationId: 'cong-1',
  isActive: true,
  status: 'active',
  isElder: false,
  isMinisterialServant: false,
});

class FakeCongregationRepository implements CongregationRepository {
  public accessData: Record<string, unknown> | null = null;
  public systemDataById = new Map<string, Record<string, unknown> | null>();
  public billingPlanData: Record<string, unknown> | null = null;
  public privatePlanData: Record<string, unknown> | null = null;
  public calls: string[] = [];

  async getEmailDomainData(): Promise<Record<string, unknown> | null> {
    return null;
  }

  async getDisplayNameData(): Promise<Record<string, unknown> | null> {
    return null;
  }

  async getBillingPlanData(): Promise<Record<string, unknown> | null> {
    this.calls.push('billing');
    return this.billingPlanData;
  }

  async getPrivatePlanData(): Promise<Record<string, unknown> | null> {
    this.calls.push('private-plan');
    return this.privatePlanData;
  }

  async getAccessData(): Promise<Record<string, unknown> | null> {
    this.calls.push('access');
    return this.accessData;
  }

  async getSystemData(docId: string): Promise<Record<string, unknown> | null> {
    this.calls.push(`system:${docId}`);
    return this.systemDataById.get(docId) ?? null;
  }
}

describe('congregations-service repository port', () => {
  let repo: FakeCongregationRepository;

  beforeEach(() => {
    repo = new FakeCongregationRepository();
    __setCongregationRepositoryForTests(repo);
    mockGetActiveUsers.mockResolvedValue([]);
  });

  afterEach(() => {
    __resetCongregationRepositoryForTests();
    mockGetActiveUsers.mockReset();
  });

  it('builds access state from repository data and checks system documents first', async () => {
    repo.accessData = {
      displayName: 'Congregacion Centro',
      slug: 'centro',
      disabled: true,
      deactivationReason: 'payment_overdue',
    };

    const state = await getCongregationAccessState('cong-1');

    expect(repo.calls).toEqual([
      'access',
      'system:maintenance',
      'system:congregationAccess',
      'system:platform',
    ]);
    expect(state).toMatchObject({
      isBlocked: true,
      reason: 'payment_overdue',
      congregationId: 'cong-1',
      congregationName: 'Congregacion Centro',
      firebaseName: 'centro',
      source: 'congregation',
    });
  });

  describe('access block expiration', () => {
    const HOUR_MS = 60 * 60 * 1000;
    const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

    it.each(['paused', 'blocked', 'archived'])(
      'keeps a %s congregation blocked after 5 hours without an end date',
      async (lifecycleStatus) => {
        repo.accessData = { lifecycleStatus, isActive: false, updatedAt: hoursFromNow(-6) };

        const state = await getCongregationAccessState('cong-1');

        expect(state).toMatchObject({ isBlocked: true, source: 'congregation' });
        expect(state.blockedUntil).toBeUndefined();
      }
    );

    it('honors lifecycleStatus when isActive was left out of sync', async () => {
      repo.accessData = { lifecycleStatus: 'blocked', isActive: true, updatedAt: hoursFromNow(-6) };

      await expect(getCongregationAccessState('cong-1')).resolves.toMatchObject({ isBlocked: true });
    });

    it('reports pausedUntil as the end of a pause', async () => {
      const pausedUntil = hoursFromNow(48);
      repo.accessData = {
        lifecycleStatus: 'paused',
        isActive: false,
        updatedAt: hoursFromNow(-6),
        pausedUntil,
      };

      await expect(getCongregationAccessState('cong-1')).resolves.toMatchObject({
        isBlocked: true,
        blockedUntil: pausedUntil.toISOString(),
      });
    });

    it('ends a pause when pausedUntil is reached', async () => {
      repo.accessData = {
        lifecycleStatus: 'paused',
        isActive: false,
        updatedAt: hoursFromNow(-2),
        pausedUntil: hoursFromNow(-1),
      };

      await expect(getCongregationAccessState('cong-1')).resolves.toMatchObject({ isBlocked: false });
    });

    it('does not end an administrative block with pausedUntil', async () => {
      repo.accessData = {
        lifecycleStatus: 'blocked',
        isActive: false,
        updatedAt: hoursFromNow(-2),
        pausedUntil: hoursFromNow(-1),
      };

      await expect(getCongregationAccessState('cong-1')).resolves.toMatchObject({ isBlocked: true });
    });

    it.each([
      [-1, true],
      [-6, false],
    ])('caps maintenance started %i hours ago at 5 hours', async (startedHours, isBlocked) => {
      repo.accessData = {
        lifecycleStatus: 'active',
        isActive: false,
        updatedAt: hoursFromNow(startedHours),
      };

      await expect(getCongregationAccessState('cong-1')).resolves.toMatchObject({ isBlocked });
    });
  });

  it('builds plan usage from congregation plan data and active user count', async () => {
    repo.billingPlanData = {
      billing: {
        planKey: 'omp_150',
        activeUsersLimit: 120,
      },
    };
    mockGetActiveUsers.mockResolvedValue([makeUser('one'), makeUser('two')]);

    const usage = await getCongregationPlanUsage('cong-1', { forceServer: true });

    expect(repo.calls).toEqual(['billing', 'private-plan']);
    expect(mockGetActiveUsers).toHaveBeenCalledWith('cong-1');
    expect(usage).toMatchObject({
      congregationId: 'cong-1',
      planId: 'omp_150',
      activeUsersLimit: 170,
      activeUsersCount: 2,
      remainingActiveUsers: 168,
    });
  });

  it('counts from the congregation summary when the supervisor cannot list people', async () => {
    repo.billingPlanData = { billing: { planKey: 'omp_80' } };
    mockGetActiveUsers.mockRejectedValue({ code: 'functions/permission-denied' });
    mockGetDashboardSummary.mockResolvedValue({ metrics: { activeUsers: 23 } });

    await expect(getCongregationPlanUsage('cong-1')).resolves.toMatchObject({
      activeUsersLimit: 100,
      activeUsersCount: 23,
      remainingActiveUsers: 77,
    });
  });

  it('does not invent a count when there is no summary or the failure is another', async () => {
    const denied = { code: 'functions/permission-denied' };
    mockGetActiveUsers.mockRejectedValue(denied);
    mockGetDashboardSummary.mockResolvedValue(null);
    await expect(getCongregationPlanUsage('cong-1')).rejects.toBe(denied);

    const offline = { code: 'functions/unavailable' };
    mockGetDashboardSummary.mockReset();
    mockGetActiveUsers.mockRejectedValue(offline);
    await expect(getCongregationPlanUsage('cong-1')).rejects.toBe(offline);
    expect(mockGetDashboardSummary).not.toHaveBeenCalled();
  });
});
