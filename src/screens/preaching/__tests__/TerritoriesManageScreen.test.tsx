import { render } from '@testing-library/react-native';

import { useUser } from '@/src/context/user-context';
import { useActiveCongregationUsers } from '@/src/hooks/use-territories';
import { TerritoriesManageScreen } from '@/src/screens/preaching/TerritoriesManageScreen';
import type { UserPermissions } from '@/src/types/user';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('@/src/context/user-context', () => ({ useUser: jest.fn() }));
jest.mock('@/src/i18n/index', () => ({ useI18n: () => ({ t: (key: string) => key, language: 'es' }) }));
jest.mock('@/src/components/layout/PageHeader', () => ({ PageHeader: () => null }));
jest.mock('@/src/components/layout/ScreenContainer', () => ({
  ScreenContainer: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/src/components/common/ErrorState', () => ({ ErrorState: () => null }));
jest.mock('@/src/components/common/LoadingState', () => ({ LoadingState: () => null }));
jest.mock('@/src/components/preaching/PreachingGroupUserPickerModal', () => ({
  PreachingGroupUserPickerModal: () => null,
}));
jest.mock('@/src/hooks/use-territories', () => {
  const idle = { loading: false, error: null, refresh: jest.fn() };
  return {
    useActiveCongregationUsers: jest.fn(() => ({ ...idle, users: [] })),
    useMonthlyTerritoryAssignment: () => ({ ...idle, assignment: null }),
    usePreachingGroups: () => ({ ...idle, groups: [] }),
    useTerritoriesCatalog: () => ({ ...idle, territories: [] }),
    useTerritoryMutations: () => ({ saving: false }),
  };
});

const renderAs = async (territories: NonNullable<UserPermissions['predicacion']>['territories']) => {
  jest.mocked(useUser).mockReturnValue({
    appUser: { role: 'supervisor', permissions: { predicacion: { territories } } },
    uid: 'u1',
    congregationId: 'cong-1',
    loadingProfile: false,
  } as unknown as ReturnType<typeof useUser>);
  return render(<TerritoriesManageScreen />);
};

describe('TerritoriesManageScreen people directory', () => {
  // El primer render carga los módulos de React Native que se piden bajo demanda.
  beforeAll(async () => { await renderAs({ manage: true }); }, 30_000);

  beforeEach(() => jest.clearAllMocks());

  it.each(['assign', 'create', 'edit', 'delete'] as const)(
    'opens for a supervisor with only territories.%s without requesting people',
    async (action) => {
      const view = await renderAs({ [action]: true });

      expect(useActiveCongregationUsers).toHaveBeenCalledWith(null);
      expect(view.getAllByText('territoriesManagement.tabs.monthly').length).toBeGreaterThan(0);
    }
  );

  it('requests people for a supervisor who manages groups', async () => {
    await renderAs({ manage: true });

    expect(useActiveCongregationUsers).toHaveBeenCalledWith('cong-1');
  });
});
