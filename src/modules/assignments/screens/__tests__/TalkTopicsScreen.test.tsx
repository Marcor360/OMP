import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { TalkTopicPicker } from '@/src/components/meetings/weekend/TalkTopicPicker';
import { I18nProvider } from '@/src/i18n/index';
import { TalkTopicsScreen } from '@/src/modules/assignments/screens/TalkTopicsScreen';
import * as service from '@/src/modules/assignments/services/talk-topics.service';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

let mockUser: Record<string, unknown>;

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/src/modules/assignments/services/talk-topics.service', () => ({
  getTalkTopics: jest.fn(),
  saveTalkTopics: jest.fn(),
  deleteTalkTopic: jest.fn(),
}));
jest.mock('@/src/context/user-context', () => ({
  useUser: () => ({ appUser: mockUser, congregationId: 'c1', uid: 'u1', loadingProfile: false }),
}));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn(async () => true), showAlert: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));

const mocked = jest.mocked(service);
const topics = [
  { id: 't1', number: 1, title: 'La oración' },
  { id: 't2', number: 2, title: 'La familia' },
];
const renderScreen = () => render(<TalkTopicsScreen />, { wrapper: I18nProvider });

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = {
    uid: 'u1', role: 'user', isActive: true, serviceAssignments: [{ position: 'encargado', department: 'discursos' }],
  };
  mocked.getTalkTopics.mockResolvedValue(topics);
  mocked.saveTalkTopics.mockResolvedValue(topics);
});

it('adds several pasted topics at once', async () => {
  const view = await renderScreen();

  await fireEvent.changeText(await view.findByLabelText('Temas, uno por línea'), '3 La esperanza\nEspecial');
  await fireEvent.press(view.getByText('Agregar a la lista'));

  await waitFor(() => expect(mocked.saveTalkTopics).toHaveBeenCalledWith('c1', [
    { number: 3, title: 'La esperanza' }, { number: null, title: 'Especial' },
  ]));
});

it('edits a topic in place and keeps what was typed when saving fails', async () => {
  mocked.saveTalkTopics.mockRejectedValueOnce(new Error('El numero o el titulo ya esta en la lista: 2. La familia'));
  const view = await renderScreen();

  await fireEvent.press(await view.findByLabelText('Editar 1. La oración'));
  await fireEvent.changeText(view.getByLabelText('Número'), '2');
  await fireEvent.press(view.getByText('Guardar'));
  await waitFor(() => expect(showAlert).toHaveBeenCalledWith('Error', expect.stringContaining('DIS-007')));
  expect(view.getByLabelText('Número').props.value).toBe('2');

  await fireEvent.changeText(view.getByLabelText('Número'), '7');
  await fireEvent.press(view.getByText('Guardar'));
  await waitFor(() => expect(mocked.saveTalkTopics).toHaveBeenLastCalledWith('c1', [{ topicId: 't1', number: 7, title: 'La oración' }]));
  await waitFor(() => expect(view.queryByLabelText('Número')).toBeNull());
});

it('finds a topic without accents and asks before deleting it', async () => {
  mocked.deleteTalkTopic.mockResolvedValue([topics[1]]);
  const view = await renderScreen();

  await fireEvent.changeText(await view.findByLabelText('Buscar por número o título'), 'oracion');
  expect(view.queryByText('2. La familia')).toBeNull();
  await fireEvent.press(view.getByLabelText('Eliminar 1. La oración'));

  await waitFor(() => expect(mocked.deleteTalkTopic).toHaveBeenCalledWith('c1', 't1'));
  expect(confirmAlert).toHaveBeenCalled();
});

it('does not read or edit the list without the responsibility', async () => {
  mockUser = { ...mockUser, serviceAssignments: [{ position: 'auxiliar', department: 'discursos' }] };
  const view = await renderScreen();

  expect(await view.findByText('Solo un administrador o el encargado de discursos puede editar los temas.')).toBeTruthy();
  expect(mocked.getTalkTopics).not.toHaveBeenCalled();
});

it('offers the list when writing the talk of a weekend meeting', async () => {
  const onSelect = jest.fn();
  const view = await render(<TalkTopicPicker onSelect={onSelect} />, { wrapper: I18nProvider });
  expect(mocked.getTalkTopics).not.toHaveBeenCalled();

  await fireEvent.press(await view.findByText('Elegir de la lista'));
  await fireEvent.press(await view.findByText('2. La familia'));

  expect(onSelect).toHaveBeenCalledWith('La familia');
});
