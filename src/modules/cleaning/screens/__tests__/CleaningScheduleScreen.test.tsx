import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { useUser } from '@/src/context/user-context';
import { CleaningScheduleScreen } from '@/src/modules/cleaning/screens/CleaningScheduleScreen';
import { getCleaningGroups } from '@/src/modules/cleaning/services/cleaning-service';
import {
  getCleaningScheduleItems,
  getCleaningSchedules,
  saveCleaningScheduleItems,
} from '@/src/services/cleaning/cleaning-schedule-service';
import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));
jest.mock('@/src/context/user-context', () => ({ useUser: jest.fn() }));
jest.mock('@/src/i18n/index', () => {
  const t = (key: string, values?: Record<string, unknown>) =>
    key === 'cleaning.rotation.groupTurns' ? `${values?.group}=${values?.count}` : key;
  return { useI18n: () => ({ t, language: 'es' }) };
});
jest.mock('@/src/components/layout/PageHeader', () => ({ PageHeader: () => null }));
jest.mock('@/src/components/layout/ScreenContainer', () => ({
  ScreenContainer: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/src/components/common/ErrorState', () => ({ ErrorState: () => null }));
jest.mock('@/src/components/common/LoadingState', () => ({ LoadingState: () => null }));
jest.mock('@/src/components/forms/DatePickerModal', () => ({ DatePickerModal: () => null }));
jest.mock('@/src/modules/cleaning/services/cleaning-service', () => ({ getCleaningGroups: jest.fn() }));
jest.mock('@/src/services/meetings/meetings-service', () => ({ getMeetingsByWeek: jest.fn() }));
jest.mock('@/src/services/cleaning/cleaning-schedule-service', () => ({
  createCleaningSchedule: jest.fn(async () => 'new-schedule'),
  getCleaningScheduleItems: jest.fn(),
  getCleaningSchedules: jest.fn(),
  publishCleaningSchedule: jest.fn(),
  saveCleaningScheduleItems: jest.fn(),
}));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn(), showAlert: jest.fn() }));

const dayFromToday = (days: number): Date => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(12, 0, 0, 0);
  return date;
};

const setup = async () => {
  const view = await render(<CleaningScheduleScreen />);
  await waitFor(() => view.getByText('cleaning.rotation.assign'));
  return view;
};

const press = async (element: Parameters<typeof fireEvent.press>[0]) => {
  await act(async () => { await fireEvent.press(element); });
};

const savedGroups = () =>
  jest.mocked(saveCleaningScheduleItems).mock.calls[0][0].items.map((item) => item.cleaningGroupId);

describe('CleaningScheduleScreen rotation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useUser).mockReturnValue({
      appUser: { role: 'admin' }, uid: 'u1', congregationId: 'cong-1', loadingProfile: false,
    } as unknown as ReturnType<typeof useUser>);
    jest.mocked(getCleaningGroups).mockResolvedValue([
      { id: 'g1', name: 'Grupo 1', isActive: true, memberCount: 4 },
      { id: 'g2', name: 'Grupo 2', isActive: true, memberCount: 4 },
      { id: 'g3', name: 'Grupo 3', isActive: false, memberCount: 4 },
    ] as Awaited<ReturnType<typeof getCleaningGroups>>);
    jest.mocked(getMeetingsByWeek).mockResolvedValue(
      [1, 8, 15].map((days) => ({
        id: `m${days}`, title: `Reunión ${days}`, type: 'weekend', meetingDate: dayFromToday(days),
      })) as unknown as Awaited<ReturnType<typeof getMeetingsByWeek>>
    );
    jest.mocked(getCleaningSchedules).mockResolvedValue([
      { id: 'previous', title: 'Anterior', status: 'published', startDate: '2020-01-01', endDate: '2020-01-31' },
    ] as Awaited<ReturnType<typeof getCleaningSchedules>>);
    jest.mocked(getCleaningScheduleItems).mockResolvedValue([
      { meetingDate: '2020-01-30', meetingType: 'weekend', cleaningGroupId: 'g1', status: 'scheduled' },
    ] as Awaited<ReturnType<typeof getCleaningScheduleItems>>);
  });

  // El primer render carga los módulos de React Native que se piden bajo demanda.
  it('shows the groups before assigning them', async () => {
    expect((await setup()).getByText('Grupo 1=0')).toBeTruthy();
  }, 30_000);

  it('continues from the previous schedule without saving, and saves on request', async () => {
    const view = await setup();
    await press(view.getByText('cleaning.rotation.assign'));

    expect(getCleaningScheduleItems).toHaveBeenCalledWith({ congregationId: 'cong-1', scheduleId: 'previous' });
    expect(view.getByText('Grupo 1=1')).toBeTruthy();
    expect(view.getByText('Grupo 2=2')).toBeTruthy();
    expect(view.queryByText('Grupo 3=0')).toBeNull();
    expect(saveCleaningScheduleItems).not.toHaveBeenCalled();

    await press(view.getByText('cleaning.scheduleSave'));
    expect(savedGroups()).toEqual(['g2', 'g1', 'g2']);
  });

  it('undoes the rotation', async () => {
    const view = await setup();
    await press(view.getByText('cleaning.rotation.assign'));
    await press(view.getByText('cleaning.rotation.undo'));

    expect(view.getByText('Grupo 2=0')).toBeTruthy();
    expect(view.queryByText('cleaning.rotation.undo')).toBeNull();
  });

  it('asks before replacing a complete list', async () => {
    jest.mocked(confirmAlert).mockResolvedValue(false);
    const view = await setup();
    await press(view.getByText('cleaning.rotation.assign'));
    await press(view.getByText('cleaning.rotation.redo'));

    expect(confirmAlert).toHaveBeenCalledTimes(1);
    expect(getCleaningScheduleItems).toHaveBeenCalledTimes(1);
  });

  it('drops the rotation when another draft is opened while the history loads', async () => {
    type Items = Awaited<ReturnType<typeof getCleaningScheduleItems>>;
    let finishHistory: (items: Items) => void = () => undefined;
    jest.mocked(getCleaningSchedules).mockResolvedValue([
      { id: 'previous', title: 'Anterior', status: 'published', startDate: '2020-01-01', endDate: '2020-01-31' },
      { id: 'draft', title: 'Otro borrador', status: 'draft', startDate: '2027-01-01', endDate: '2027-01-31' },
    ] as Awaited<ReturnType<typeof getCleaningSchedules>>);
    jest.mocked(getCleaningScheduleItems).mockImplementation(({ scheduleId }) =>
      scheduleId === 'previous' ? new Promise((resolve) => { finishHistory = resolve; }) : Promise.resolve([])
    );
    const view = await setup();
    await press(view.getByText('cleaning.rotation.assign'));
    await press(view.getByText('Otro borrador'));
    await act(async () => { finishHistory([]); });

    expect(view.getByText('Grupo 1=0')).toBeTruthy();
    expect(view.getByText('Grupo 2=0')).toBeTruthy();
  });

  it('reports a failed history read and leaves the list untouched', async () => {
    jest.mocked(getCleaningScheduleItems).mockRejectedValue(new Error('offline'));
    const view = await setup();
    await press(view.getByText('cleaning.rotation.assign'));

    expect(showAlert).toHaveBeenCalledWith('cleaning.rotation.failed', expect.any(String));
    expect(view.getByText('Grupo 2=0')).toBeTruthy();
  });
});
