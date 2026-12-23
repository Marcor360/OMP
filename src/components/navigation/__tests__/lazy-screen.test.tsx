import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { lazyScreen } from '@/src/components/navigation/lazy-screen';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('@/src/i18n/index', () => ({ useOptionalI18n: () => ({ t: (key: string) => key }) }));

const Greeting = ({ name }: { name: string }) => <Text>{`hola ${name}`}</Text>;

describe('lazyScreen', () => {
  it('muestra la carga, después la pantalla con sus props y no la vuelve a pedir', async () => {
    const load = jest.fn(async () => Greeting);
    const Screen = lazyScreen(load);

    const first = await render(<Screen name="Ana" />);
    expect(await screen.findByText('hola Ana')).toBeTruthy();
    await first.unmount();

    await render(<Screen name="Luis" />);
    expect(screen.getByText('hola Luis')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('explica el fallo y permite reintentar', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const load = jest.fn(async () => Greeting).mockRejectedValueOnce(new Error('sin red'));
    const Screen = lazyScreen(load);

    await render(<Screen name="Ana" />);
    expect(await screen.findByText('system.screenLoadFailed')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText('common.retry'));
    });
    expect(await screen.findByText('hola Ana')).toBeTruthy();
  });
});
