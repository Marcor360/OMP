import { render } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { LoginScreen } from '@/src/screens/auth/LoginScreen';
import { getBiometricAvailability } from '@/src/services/security/biometric-service';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/src/hooks/use-auth', () => ({ useAuth: () => ({ login: jest.fn() }) }));
jest.mock('@/src/services/security/biometric-service', () => ({ getBiometricAvailability: jest.fn() }));

const HINT = 'Después de iniciar sesión, abrirás OMP con tu huella o rostro.';
const renderScreen = () => render(<LoginScreen />, { wrapper: I18nProvider });

it('explains the biometric unlock on a phone that has it', async () => {
  jest.mocked(getBiometricAvailability).mockResolvedValue({ hasHardware: true, isEnrolled: true });
  const { findByText } = await renderScreen();

  expect(await findByText(HINT)).toBeTruthy();
});

it('does not mention biometrics where there is none, as on the web', async () => {
  jest.mocked(getBiometricAvailability).mockResolvedValue({ hasHardware: false, isEnrolled: false });
  const { findByText, queryByText } = await renderScreen();

  expect(await findByText('Iniciar sesión')).toBeTruthy();
  expect(queryByText(HINT)).toBeNull();
});
