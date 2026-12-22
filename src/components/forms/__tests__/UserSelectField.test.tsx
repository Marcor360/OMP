import { fireEvent, render } from '@testing-library/react-native';

import { UserSelectField } from '@/src/components/forms/UserSelectField';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/src/i18n/index', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
jest.mock('@/src/services/users/active-users-service', () => ({}));

const users: ActiveCongregationUser[] = Array.from({ length: 270 }, (_, index) => ({
  uid: `u${index}`,
  displayName: `Persona ${String(index).padStart(3, '0')}`,
  congregationId: 'cong-1',
  isActive: true,
  isElder: false,
  isMinisterialServant: false,
}));

const openPicker = async (props: Partial<React.ComponentProps<typeof UserSelectField>> = {}) => {
  const onSelect = jest.fn();
  const view = await render(
    <UserSelectField title="Lector" users={users} placeholder="Elegir" onSelect={onSelect} {...props} />
  );
  await fireEvent.press(view.getByRole('button'));
  return { view, onSelect };
};

describe('UserSelectField', () => {
  it('draws only part of a large congregation', async () => {
    const { view } = await openPicker();

    expect(view.getByText('Persona 000')).toBeTruthy();
    expect(view.queryByText('Persona 269')).toBeNull();
  });

  it('returns the chosen person and closes', async () => {
    const { view, onSelect } = await openPicker();
    await fireEvent.press(view.getByLabelText('Persona 003'));

    expect(onSelect).toHaveBeenCalledWith(users[3]);
    expect(view.queryByText('Persona 004')).toBeNull();
  });

  it('does not let a blocked person be chosen', async () => {
    const { view, onSelect } = await openPicker({ blockedUserIds: new Set(['u1']) });
    await fireEvent.press(view.getByLabelText('Persona 001'));

    expect(view.getByText('assignments.outgoingTalkBlocked')).toBeTruthy();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows the saved name when the person is no longer listed', async () => {
    const view = await render(
      <UserSelectField title="Lector" users={[]} selectedUserId="gone" selectedName="Ana" placeholder="Elegir" onSelect={jest.fn()} />
    );

    expect(view.getByText('Ana')).toBeTruthy();
  });
});
