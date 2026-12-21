import { fireEvent, render } from '@testing-library/react-native';

import { BillingRestrictionGate } from '@/src/components/billing/BillingRestrictionGate';
import { useUser } from '@/src/context/user-context';
import { I18nProvider } from '@/src/i18n';
import { canViewBilling } from '@/src/utils/users/billing-permissions';

const mockPush = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/src/context/user-context', () => ({ useUser: jest.fn() }));
jest.mock('@/src/utils/users/billing-permissions', () => ({ canViewBilling: jest.fn() }));

const mockedUseUser = jest.mocked(useUser);
const mockedCanViewBilling = jest.mocked(canViewBilling);

const setUser = (kind: 'none' | 'grace' | 'restricted', isAdminOrSupervisor = true) => {
  mockedUseUser.mockReturnValue({
    appUser: {},
    isSessionValid: true,
    isAdminOrSupervisor,
    congregationAccess: {
      billingRestriction:
        kind === 'grace' ? { kind, graceUntilMs: Date.UTC(2026, 11, 28, 12) } : { kind },
    },
  } as unknown as ReturnType<typeof useUser>);
};

describe('BillingRestrictionGate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedCanViewBilling.mockReturnValue(false);
  });

  it('renders nothing while billing is fine', async () => {
    setUser('none');
    const view = await render(
      <I18nProvider>
        <BillingRestrictionGate />
      </I18nProvider>
    );
    expect(view.queryByText('Entendido')).toBeNull();
  });

  it('renders nothing for general users', async () => {
    setUser('restricted', false);
    const view = await render(
      <I18nProvider>
        <BillingRestrictionGate />
      </I18nProvider>
    );
    expect(view.queryByText('Entendido')).toBeNull();
  });

  it('explains the restriction and who to contact, then closes', async () => {
    setUser('restricted');
    const view = await render(
      <I18nProvider>
        <BillingRestrictionGate />
      </I18nProvider>
    );

    expect(view.getByText('Funciones administrativas restringidas')).toBeTruthy();
    expect(view.getByText('Avisa a la persona responsable de pagos de tu congregación.')).toBeTruthy();
    expect(view.queryByText('Ir a Pagos')).toBeNull();

    await fireEvent.press(view.getByText('Entendido'));
    expect(view.queryByText('Funciones administrativas restringidas')).toBeNull();
  });

  it('gives billing viewers the grace date and a shortcut to billing', async () => {
    mockedCanViewBilling.mockReturnValue(true);
    setUser('grace');
    const view = await render(
      <I18nProvider>
        <BillingRestrictionGate />
      </I18nProvider>
    );

    expect(view.getByText(/28 de diciembre de 2026/)).toBeTruthy();
    await fireEvent.press(view.getByText('Ir a Pagos'));
    expect(mockPush).toHaveBeenCalledWith('/(protected)/billing');
    expect(view.queryByText('Ir a Pagos')).toBeNull();
  });
});
