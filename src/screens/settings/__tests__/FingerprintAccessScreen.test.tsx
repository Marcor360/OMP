import { fireEvent, render } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { FingerprintAccessScreen } from '@/src/screens/settings/FingerprintAccessScreen';
import * as service from '@/src/services/auth/passkey-service';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/src/lib/firebase/app', () => ({ auth: {}, functions: {} }));
jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('firebase/auth', () => ({}));
jest.mock('@/src/services/auth/passkey-service', () => ({
  ...jest.requireActual('@/src/services/auth/passkey-service'),
  getDevicePasskeyId: jest.fn(async () => null),
  isPasskeySupported: jest.fn(),
  listPasskeys: jest.fn(),
}));
jest.mock('@/src/context/toast-context', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));

const mocked = jest.mocked(service);
const functionsError = (code: string, message: string) => Object.assign(new Error(message), { code: `functions/${code}` });
const unreachable = functionsError('internal', 'internal [0]');
const renderScreen = () => render(<FingerprintAccessScreen />, { wrapper: I18nProvider });

beforeEach(() => {
  mocked.isPasskeySupported.mockResolvedValue(true);
  mocked.listPasskeys.mockResolvedValue([]);
});

it('says the computer lacks the feature even when the service does not answer', async () => {
  mocked.isPasskeySupported.mockResolvedValue(false);
  mocked.listPasskeys.mockRejectedValue(unreachable);
  const { findByText, queryByText } = await renderScreen();

  expect(await findByText('No cuentas con esta funcionalidad')).toBeTruthy();
  expect(queryByText('Activar en este equipo')).toBeNull();

  mocked.isPasskeySupported.mockResolvedValue(true);
  mocked.listPasskeys.mockResolvedValue([]);
  await fireEvent.press(await findByText('Volver a comprobar'));
  expect(await findByText('Activar en este equipo')).toBeTruthy();
});

it('keeps the other computers removable from one without a reader', async () => {
  mocked.isPasskeySupported.mockResolvedValue(false);
  mocked.listPasskeys.mockResolvedValue([{ id: 'p1', label: 'Windows, Edge', createdAt: null, lastUsedAt: null }]);
  const { findByLabelText } = await renderScreen();

  expect(await findByLabelText('Quitar Windows, Edge')).toBeTruthy();
});

it('separates an unreachable service from a computer without a reader', async () => {
  mocked.listPasskeys.mockRejectedValue(unreachable);
  const { findByText, queryByText } = await renderScreen();

  expect(await findByText('Entrar con huella no está disponible por ahora')).toBeTruthy();
  expect(queryByText(/internal|SIS-004/)).toBeNull();
});

it('still reports real server errors', async () => {
  mocked.listPasskeys.mockRejectedValue(functionsError('internal', 'internal [500]'));
  const { findByText } = await renderScreen();

  expect(await findByText(/SIS-004/)).toBeTruthy();
});
