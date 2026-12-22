import { fireEvent, render } from '@testing-library/react-native';

import { PlanningHealthCard } from '@/src/components/dashboard/PlanningHealthCard';
import { I18nProvider } from '@/src/i18n/index';
import { getPlanningHealth, type PlanningHealth } from '@/src/services/planning/planning-health-service';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/src/services/planning/planning-health-service', () => ({ getPlanningHealth: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const health = (overrides: Partial<PlanningHealth>): PlanningHealth => ({
  pendingDrafts: { meetings: 0, hospitality: 0 },
  emptySlots: 0,
  meetingsWithEmptySlots: 0,
  conflicts: 0,
  windowDays: 28,
  startDate: '2027-01-01',
  endDate: '2027-01-29',
  ...overrides,
});

const routes = {
  drafts: '/(protected)/meetings/manage',
  emptySlots: '/(protected)/meetings/manage',
  conflicts: '/(protected)/assignments/outgoing-talks',
} as const;

beforeEach(() => mockPush.mockClear());

it('shows only pending indicators and opens the matching screen', async () => {
  jest.mocked(getPlanningHealth).mockResolvedValue(health({ emptySlots: 3, conflicts: 1 }));
  const { findByRole, queryByText } = await render(
    <PlanningHealthCard congregationId="cong-1" routes={routes} reloadToken={0} />,
    { wrapper: I18nProvider }
  );

  const conflicts = await findByRole('button', { name: '1 Conflictos con discursos fuera' });
  expect(await findByRole('button', { name: '3 Puestos sin asignar' })).toBeTruthy();
  expect(queryByText('Reuniones sin publicar')).toBeNull();

  await fireEvent.press(conflicts);
  expect(mockPush).toHaveBeenCalledWith('/(protected)/assignments/outgoing-talks');
});

it('shows the all clear state when nothing is pending', async () => {
  jest.mocked(getPlanningHealth).mockResolvedValue(health({}));
  const { findByText } = await render(
    <PlanningHealthCard congregationId="cong-1" routes={routes} reloadToken={0} />,
    { wrapper: I18nProvider }
  );

  expect(await findByText('Todo al día: sin borradores, huecos ni conflictos.')).toBeTruthy();
});
