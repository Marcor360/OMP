import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useUsersSearch } from '@/src/screens/users/use-users-search';
import { getAllUsers } from '@/src/services/users/users-service';
import type { AppUser } from '@/src/types/user';

jest.mock('@/src/services/users/users-service', () => ({ getAllUsers: jest.fn() }));

const person = (displayName: string) => ({ uid: displayName, displayName, email: '' }) as AppUser;
const firstPage = [person('Ana Ruiz'), person('José Pérez')];
const everyone = [...firstPage, person('Zoé Pérez')];
const mockedGetAll = jest.mocked(getAllUsers);

const renderSearch = (hasMore: boolean) =>
  renderHook(() => useUsersSearch({ congregationId: 'c1', loadedUsers: firstPage, hasMore }));

beforeEach(() => {
  mockedGetAll.mockReset();
  mockedGetAll.mockResolvedValue(everyone);
});

it('no pide el directorio mientras no se busca', async () => {
  const { result } = await renderSearch(true);

  expect(result.current.results).toEqual(firstPage);
  expect(mockedGetAll).not.toHaveBeenCalled();
});

it('encuentra a quien está en una página sin cargar, con una sola consulta', async () => {
  const { result } = await renderSearch(true);
  await act(async () => result.current.setSearch('per'));
  await act(async () => result.current.setSearch('perez'));

  await waitFor(() => expect(result.current.results.map((user) => user.uid)).toEqual(['José Pérez', 'Zoé Pérez']));
  expect(mockedGetAll).toHaveBeenCalledTimes(1);
});

it('busca sin consultar cuando la lista ya está completa', async () => {
  const { result } = await renderSearch(false);
  await act(async () => result.current.setSearch('ruiz ana'));

  expect(result.current.results.map((user) => user.uid)).toEqual(['Ana Ruiz']);
  expect(mockedGetAll).not.toHaveBeenCalled();
});

it('avisa si falla y permite reintentar', async () => {
  mockedGetAll.mockRejectedValueOnce(new Error('sin red'));
  const { result } = await renderSearch(true);
  await act(async () => result.current.setSearch('zoe'));
  await waitFor(() => expect(result.current.error).toBeTruthy());

  await act(async () => result.current.reload());

  expect(result.current.error).toBeNull();
  expect(result.current.results.map((user) => user.uid)).toEqual(['Zoé Pérez']);
  expect(mockedGetAll).toHaveBeenLastCalledWith('c1', { forceServer: true });
});
