import { fireEvent, render } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

import { HospitalityMeetingCard } from '@/src/modules/assignments/components/HospitalityMeetingCard';

jest.mock('@/src/modules/assignments/hooks/useHospitalityScheduleBuilder', () => ({
  rolesForMeetingType: () => ['microphoneOne', 'microphoneTwo'],
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

type Props = ComponentProps<typeof HospitalityMeetingCard>;

const buildProps = (overrides: Partial<Props> = {}): Props => ({
  row: {
    meetingDate: '2026-12-24', meetingType: 'weekend', meetingTitle: 'Reunión de prueba',
    assignments: { microphoneOne: 'u1' },
  } as unknown as Props['row'],
  optionalRoles: {} as Props['optionalRoles'],
  usersById: new Map([['u1', { displayName: 'Luis Ejemplo' }]]) as unknown as Props['usersById'],
  expanded: true,
  published: false,
  midweekLabel: 'Entre semana',
  weekendLabel: 'Fin de semana',
  unassignedLabel: 'Sin asignar',
  awaitingLabel: 'Por asignar',
  substituteLabel: 'Sustituir',
  formatDate: () => 'Jue 24 dic',
  roleLabel: (role) => (role === 'microphoneOne' ? 'Micrófono 1' : 'Micrófono 2'),
  conflictFor: () => undefined,
  onToggle: jest.fn(),
  onSelectRole: jest.fn(),
  ...overrides,
});

it('conserva fecha, avance, puestos y personas de la lista', async () => {
  const view = await render(<HospitalityMeetingCard {...buildProps()} />);

  for (const text of ['Jue 24 dic', 'Fin de semana', 'Reunión de prueba', '1/2', 'Micrófono 1', 'Luis Ejemplo', 'Micrófono 2', 'Sin asignar']) {
    expect(view.getByText(text)).toBeTruthy();
  }
});

it('anuncia a quién le toca cada puesto y abre el puesto elegido', async () => {
  const props = buildProps();
  const view = await render(<HospitalityMeetingCard {...props} />);

  await fireEvent.press(view.getByLabelText('Micrófono 1, Jue 24 dic, Luis Ejemplo'));

  expect(props.onSelectRole).toHaveBeenCalledWith(props.row, 'microphoneOne');
  expect(view.getByLabelText('Micrófono 2, Jue 24 dic, Sin asignar')).toBeTruthy();
});

it('cerrada solo muestra el encabezado', async () => {
  const view = await render(<HospitalityMeetingCard {...buildProps({ expanded: false })} />);

  expect(view.getByText('1/2')).toBeTruthy();
  expect(view.queryByText('Micrófono 1')).toBeNull();
});
