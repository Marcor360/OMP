import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { UnavailabilityScreen } from '@/src/modules/assignments/screens/UnavailabilityScreen';
import * as service from '@/src/modules/assignments/services/unavailability.service';
import { formatDateKey } from '@/src/utils/dates/date-key';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

let mockUser: Record<string, unknown>;

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/src/modules/assignments/services/unavailability.service', () => ({
  getMyUnavailablePeriods: jest.fn(),
  getCongregationUnavailablePeriods: jest.fn(),
  saveUnavailablePeriod: jest.fn(),
  deleteUnavailablePeriod: jest.fn(),
}));
jest.mock('@/src/services/users/active-users-service', () => ({
  getActiveCongregationUsers: jest.fn(async () => [{ uid: 'u2', displayName: 'Hermano Dos' }]),
}));
jest.mock('@/src/context/user-context', () => ({
  useUser: () => ({ appUser: mockUser, congregationId: 'c1', uid: 'u1', loadingProfile: false }),
}));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn(async () => true), showAlert: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));

const mocked = jest.mocked(service);
const today = formatDateKey(new Date());
const renderScreen = () => render(<UnavailabilityScreen />, { wrapper: I18nProvider });

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { uid: 'u1', displayName: 'Hermano Uno', role: 'user', isActive: true };
  mocked.getMyUnavailablePeriods.mockResolvedValue([]);
  mocked.getCongregationUnavailablePeriods.mockResolvedValue([{ uid: 'u2', startDate: '2099-01-03', endDate: '2099-01-05' }]);
  mocked.saveUnavailablePeriod.mockResolvedValue({ assignedDates: [] });
});

it('lets a member save only their own absence', async () => {
  const { findByText, queryByText } = await renderScreen();

  await fireEvent.press(await findByText('Guardar ausencia'));

  await waitFor(() => expect(mocked.saveUnavailablePeriod).toHaveBeenCalledWith({ startDate: today, endDate: today }));
  expect(queryByText('Persona')).toBeNull();
  expect(mocked.getCongregationUnavailablePeriods).not.toHaveBeenCalled();
});

it('warns when the saved dates already have assignments', async () => {
  mocked.saveUnavailablePeriod.mockResolvedValue({ assignedDates: ['2099-01-04'] });
  const { findByText } = await renderScreen();

  await fireEvent.press(await findByText('Guardar ausencia'));

  await waitFor(() => expect(showAlert).toHaveBeenCalledWith(
    'Ya hay asignaciones en esas fechas', expect.stringContaining('2099')
  ));
});

it('shows a manager every absence and deletes the chosen one', async () => {
  mockUser = { ...mockUser, role: 'admin' };
  const { findByText, findByLabelText } = await renderScreen();

  expect(await findByText('Hermano Dos')).toBeTruthy();
  await fireEvent.press(await findByLabelText(/^Eliminar ausencia de Hermano Dos/));

  await waitFor(() => expect(mocked.deleteUnavailablePeriod).toHaveBeenCalledWith({
    userId: 'u2', startDate: '2099-01-03', endDate: '2099-01-05',
  }));
  expect(confirmAlert).toHaveBeenCalled();
});
