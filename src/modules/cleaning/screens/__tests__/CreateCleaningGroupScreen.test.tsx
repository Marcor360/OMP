import { render } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { CreateCleaningGroupScreen } from '@/src/modules/cleaning/screens/CreateCleaningGroupScreen';

let mockCanManage = false;

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/src/modules/cleaning/hooks/use-cleaning-permission', () => ({
  useCleaningPermission: () => ({ canManage: mockCanManage, congregationId: 'c1', uid: 'u1', loading: false }),
}));
jest.mock('@/src/modules/cleaning/context/CleaningCacheContext', () => ({ useCleaningCache: () => ({ refreshAll: jest.fn() }) }));
jest.mock('@/src/modules/cleaning/services/cleaning-service', () => ({ createCleaningGroup: jest.fn() }));
jest.mock('@/src/modules/cleaning/screens/AddMembersToCleaningGroupModal', () => ({ AddMembersToCleaningGroupModal: () => null }));
jest.mock('@/src/modules/cleaning/components/CleaningGroupForm', () => {
  const { Text } = jest.requireActual('react-native');
  return { CleaningGroupForm: () => <Text>formulario</Text>, validateCleaningGroupForm: jest.fn() };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));

it.each([[true, false], [false, true]])('con permiso %s, acceso denegado %s', async (canManage, denied) => {
  mockCanManage = canManage;
  const view = await render(<CreateCleaningGroupScreen />, { wrapper: I18nProvider });

  expect(Boolean(view.queryByText('Acceso denegado'))).toBe(denied);
  expect(Boolean(view.queryByText('formulario'))).toBe(canManage);
});
