import { fireEvent, render } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { OutgoingTalksScreen } from '@/src/modules/assignments/screens/OutgoingTalksScreen';
import { subscribeToOutgoingTalks } from '@/src/modules/assignments/services/outgoing-talks.service';
import { getAllUsers } from '@/src/services/users/users-service';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/src/modules/assignments/services/outgoing-talks.service', () => ({ subscribeToOutgoingTalks: jest.fn() }));
jest.mock('@/src/services/users/users-service', () => ({ getAllUsers: jest.fn() }));
jest.mock('@/src/services/hospitality-microphones/planning-availability', () => ({ getPlanningAvailability: jest.fn() }));
jest.mock('@/src/services/meetings/weekend-assignment-conflict-service', () => ({
  assertUserIsFreeForOutgoingTalk: jest.fn(),
  getWeekendAssignedUserIdsForWeek: jest.fn(async () => new Set()),
}));
const mockManager = { uid: 'a1', displayName: 'Encargado', role: 'admin', isActive: true };
jest.mock('@/src/context/user-context', () => ({
  useUser: () => ({ appUser: mockManager, congregationId: 'c1', uid: 'a1', loadingProfile: false }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));

const mockedSubscribe = jest.mocked(subscribeToOutgoingTalks);
const renderScreen = () => render(<OutgoingTalksScreen />, { wrapper: I18nProvider });

beforeEach(() => {
  jest.mocked(getAllUsers).mockResolvedValue([]);
  mockedSubscribe.mockImplementation((_congregationId, callback) => {
    callback([]);
    return jest.fn();
  });
});

it('elige la fecha en un calendario en lugar de escribirla', async () => {
  const view = await renderScreen();

  await fireEvent.press(await view.findByLabelText(/^Fecha \*/));

  expect(await view.findByText('Seleccionar fecha')).toBeTruthy();
});

it('no ofrece sugerir un hermano cuando nadie puede salir', async () => {
  const view = await renderScreen();

  expect(await view.findByText('No hay salidas registradas.')).toBeTruthy();
  expect(view.queryByText('Sugerir un hermano')).toBeNull();
});

it('distingue un fallo de lectura de una lista vacía', async () => {
  mockedSubscribe.mockImplementation((_congregationId, _callback, onError) => {
    onError?.(new Error('Sin conexión'));
    return jest.fn();
  });
  const view = await renderScreen();

  expect(await view.findByText('Sin conexión')).toBeTruthy();
  expect(view.queryByText('No hay salidas registradas.')).toBeNull();
});
