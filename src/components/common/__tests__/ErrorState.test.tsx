import { render } from '@testing-library/react-native';

import { ErrorState } from '@/src/components/common/ErrorState';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

it('no presenta la falta de permiso como un fallo de la app', async () => {
  const view = await render(<ErrorState denied message="Sin permiso" />);

  expect(view.getByText('Acceso denegado')).toBeTruthy();
  expect(view.queryByText('Algo salió mal')).toBeNull();
});

it('presenta un fallo real como fallo', async () => {
  const view = await render(<ErrorState message="Sin conexión" />);

  expect(view.getByText('Algo salió mal')).toBeTruthy();
});
