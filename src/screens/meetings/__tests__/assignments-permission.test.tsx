import { render, waitFor } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { MeetingFormScreen } from '@/src/screens/meetings/MeetingFormScreen';
import { MeetingsManagementScreen } from '@/src/screens/meetings/MeetingsManagementScreen';

let mockUser: Record<string, unknown>;

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('firebase/firestore', () => ({ getDocFromServer: jest.fn(), Timestamp: class Timestamp {} }));
jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('@/src/lib/firebase/app', () => ({ auth: {}, db: {}, functions: {} }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({ id: 'm1', source: 'assignments' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/src/context/auth-context', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
jest.mock('@/src/context/user-context', () => ({
  useUser: () => ({ appUser: mockUser, congregationId: 'c1', uid: 'u1', loadingProfile: false }),
}));
jest.mock('@/src/features/guided-tour/hooks/use-tour-target', () => ({ useTourTarget: () => ({}) }));
jest.mock('@/src/lib/firebase/refs', () => ({ meetingDocRef: jest.fn() }));
jest.mock('@/src/services/meetings/meetings-service', () => ({
  deleteMeeting: jest.fn(),
  getMeetingsByWeek: jest.fn(async () => []),
  getAllMeetings: jest.fn(async () => {
    const date = { toDate: () => new Date() };
    return [{ id: 'm1', type: 'weekend', publicationStatus: 'published', startDate: date, endDate: date, meetingDate: date }];
  }),
}));
jest.mock('@/src/services/meetings/meeting-publish-service', () => ({ setMeetingPublicationStatus: jest.fn() }));
jest.mock('@/src/services/meetings/manager-meetings-service', () => ({ retryMeetingCleaningSync: jest.fn() }));
jest.mock('@/src/components/cards/MeetingCard', () => ({ MeetingCard: () => null }));
jest.mock('@/src/modules/printing/components/PrintListButton', () => ({ PrintListButton: () => null }));

const meetingsPermission = {
  uid: 'u1', role: 'user', isActive: true, permissions: { reuniones: { view: true, create: true, edit: true } },
};
const meetingsLeader = { uid: 'u1', role: 'user', isActive: true, servicePosition: 'encargado', serviceDepartment: 'reuniones' };

beforeEach(() => { mockUser = meetingsPermission; });

it('explica que falta el permiso en vez de mostrar un formulario vacío', async () => {
  const view = await render(<MeetingFormScreen />, { wrapper: I18nProvider });

  await waitFor(() => expect(view.getByText('Necesitas permiso para administrar asignaciones.')).toBeTruthy());
  expect(view.queryByText('Guardar asignaciones')).toBeNull();
});

it.each([
  ['oculta', 'quien solo tiene permiso de reuniones', meetingsPermission, 0],
  ['muestra', 'el encargado de reuniones', meetingsLeader, 1],
  ['muestra', 'un administrador', { ...meetingsPermission, role: 'admin' }, 1],
])('%s el botón Asignaciones: %s', async (_case, _who, user, expected) => {
  mockUser = user;
  const view = await render(<MeetingsManagementScreen />, { wrapper: I18nProvider });

  await waitFor(() => expect(view.getByText('Editar')).toBeTruthy());
  expect(view.queryAllByText('Asignaciones')).toHaveLength(expected);
});
