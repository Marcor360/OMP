import { act, fireEvent, render } from '@testing-library/react-native';

import { useMonthlyTerritoryAssignment } from '@/src/hooks/use-territories';
import { MonthlyAssignmentSection } from '@/src/screens/preaching/territories-manage/MonthlyAssignmentSection';
import { getCurrentMonthId, getNextMonthId, type PreachingGroup, type Territory } from '@/src/types/territory';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/src/i18n/index', () => ({
  useI18n: () => ({
    t: (key: string, params?: { name?: string }) => (params?.name ? `${key}:${params.name}` : key),
    language: 'es',
  }),
}));
jest.mock('@/src/components/common/ErrorState', () => ({ ErrorState: () => null }));
jest.mock('@/src/components/common/LoadingState', () => ({ LoadingState: () => null }));
jest.mock('@/src/hooks/use-territories', () => ({ useMonthlyTerritoryAssignment: jest.fn() }));

const territories = [1, 2, 3].map(
  (number) => ({ id: `territory_${number}`, number, description: `Zona ${number}`, status: 'active' }) as Territory
);
const groups = [{ id: 'group_1', name: 'Grupo 1', isActive: true } as PreachingGroup];
const refresh = jest.fn(() => Promise.resolve());

const renderSection = (props: { initialTargetKey?: string; onSave?: jest.Mock } = {}) =>
  render(
    <MonthlyAssignmentSection
      congregationId="cong-1"
      territories={territories}
      groups={groups}
      canManage
      saving={false}
      initialTargetKey={props.initialTargetKey ?? null}
      onSave={props.onSave ?? jest.fn()}
    />
  );

describe('MonthlyAssignmentSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useMonthlyTerritoryAssignment).mockReturnValue({
      loading: false,
      error: null,
      refresh,
      assignment: {
        assignments: [
          { id: 'congregation', scope: 'congregation', territoryIds: ['territory_1'], territoryNumbers: [1] },
          { id: 'group_group_1', scope: 'group', groupId: 'group_1', territoryIds: ['territory_2'], territoryNumbers: [2] },
        ],
      },
    } as unknown as ReturnType<typeof useMonthlyTerritoryAssignment>);
  });

  it('saves only the group being edited', async () => {
    const onSave = jest.fn(() => Promise.resolve(true));
    const view = await renderSection({ onSave });

    await fireEvent.press(view.getByLabelText('common.editItemA11y:Grupo 1'));
    await fireEvent.press(view.getByText('#1')); // de la congregación: no se puede elegir
    await fireEvent.press(view.getByText('#3'));
    await fireEvent.press(view.getByText('forms.saveChanges'));

    expect(onSave).toHaveBeenCalledWith(getCurrentMonthId(), 'group_1', ['territory_2', 'territory_3']);
    expect(refresh).toHaveBeenCalled();
    expect(view.queryByText('forms.saveChanges')).toBeNull();
  });

  it('keeps the changes on screen when saving fails', async () => {
    const view = await renderSection({ initialTargetKey: 'congregation', onSave: jest.fn(() => Promise.resolve(false)) });

    await fireEvent.press(view.getByText('#3'));
    await fireEvent.press(view.getByText('forms.saveChanges'));

    expect(view.getByText('3. Zona 3')).toBeTruthy();
    expect(view.getByText('forms.saveChanges')).toBeTruthy();
  });

  it('locks the territories until the save finishes', async () => {
    let finish: (saved: boolean) => void = () => undefined;
    const onSave = jest.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    const view = await renderSection({ initialTargetKey: 'group_1', onSave });

    await fireEvent.press(view.getByText('#3'));
    await fireEvent.press(view.getByText('forms.saveChanges'));
    await fireEvent.press(view.getByText('#3'));
    expect(view.getByText('3. Zona 3')).toBeTruthy();

    await act(async () => finish(true));
    expect(view.queryByText('forms.saveChanges')).toBeNull();
  });

  it('prepares the next month', async () => {
    const view = await renderSection();
    const [, next] = view.getAllByRole('button');

    await fireEvent.press(next);

    expect(useMonthlyTerritoryAssignment).toHaveBeenLastCalledWith('cong-1', getNextMonthId());
  });
});
