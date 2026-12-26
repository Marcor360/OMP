import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { AnnouncementsScreen } from '@/src/modules/announcements/screens/AnnouncementsScreen';
import * as service from '@/src/modules/announcements/services/announcements.service';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

let mockUser: Record<string, unknown>;
let mockNextId = 0;

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-crypto', () => ({ randomUUID: () => `request-${++mockNextId}` }));
jest.mock('@/src/modules/announcements/services/announcements.service', () => ({
  getAnnouncements: jest.fn(), sendAnnouncement: jest.fn(), deleteAnnouncement: jest.fn(),
}));
jest.mock('@/src/services/events/event-planning-service', () => ({ listEventPlanningPeople: jest.fn() }));
jest.mock('@/src/context/user-context', () => ({
  useUser: () => ({ appUser: mockUser, congregationId: 'c1', uid: 'u1', loadingProfile: false }),
}));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn(), showAlert: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }), useFocusEffect: jest.fn(),
}));

const mocked = jest.mocked(service);
const renderScreen = () => render(<AnnouncementsScreen />, { wrapper: I18nProvider });
const existing = { id: 'a1', title: 'Limpieza general', body: 'Sábado a las 9.', createdByName: 'Ada', createdAt: new Date() };

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { uid: 'u1', role: 'admin', isActive: true };
  mocked.getAnnouncements.mockResolvedValue([existing]);
  mocked.sendAnnouncement.mockResolvedValue({ recipientCount: 2 });
  jest.mocked(confirmAlert).mockResolvedValue(true);
});

const write = async (screen: Awaited<ReturnType<typeof renderScreen>>) => {
  await fireEvent.changeText(await screen.findByLabelText('Título'), ' Aviso ');
  await fireEvent.changeText(screen.getByLabelText('Mensaje'), 'Texto');
};

it('lets a member read announcements without sending or deleting', async () => {
  mockUser = { ...mockUser, role: 'supervisor' };
  const { findByText, queryByText, queryByLabelText } = await renderScreen();

  expect(await findByText('Limpieza general')).toBeTruthy();
  expect(queryByText('Enviar anuncio')).toBeNull();
  expect(queryByLabelText(/^Borrar anuncio/)).toBeNull();
});

it('sends only after confirming and clears the form', async () => {
  const screen = await renderScreen();
  await write(screen);
  jest.mocked(confirmAlert).mockResolvedValueOnce(false);
  await fireEvent.press(screen.getByText('Enviar anuncio'));
  expect(mocked.sendAnnouncement).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Enviar anuncio'));
  await waitFor(() => expect(showAlert).toHaveBeenCalledWith('Éxito', 'Anuncio enviado a 2 personas.'));
  expect(mocked.sendAnnouncement).toHaveBeenCalledWith({ title: 'Aviso', body: 'Texto', requestId: expect.any(String) });
  expect(screen.getByLabelText('Título').props.value).toBe('');
});

it('keeps the text and the request id to retry a failed send', async () => {
  mocked.sendAnnouncement.mockRejectedValueOnce(new Error('network'));
  const screen = await renderScreen();
  await write(screen);
  await fireEvent.press(screen.getByText('Enviar anuncio'));
  await waitFor(() => expect(showAlert).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByText('Enviar anuncio'));
  await waitFor(() => expect(mocked.sendAnnouncement).toHaveBeenCalledTimes(2));

  const [first, second] = mocked.sendAnnouncement.mock.calls;
  expect(second).toEqual(first);
});

it('asks for both fields and deletes the chosen announcement', async () => {
  const screen = await renderScreen();
  await fireEvent.press(await screen.findByText('Enviar anuncio'));
  expect(showAlert).toHaveBeenCalledWith('Nuevo anuncio', 'Escribe el título y el mensaje.');
  expect(mocked.sendAnnouncement).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByLabelText('Borrar anuncio «Limpieza general»'));
  await waitFor(() => expect(mocked.deleteAnnouncement).toHaveBeenCalledWith('a1'));
});
