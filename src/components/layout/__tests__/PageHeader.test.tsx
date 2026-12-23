import { StyleSheet, Text, type ViewStyle } from 'react-native';
import { render } from '@testing-library/react-native';

import { PageHeader } from '@/src/components/layout/PageHeader';

let mockWidth = 360;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 740, scale: 1, fontScale: 1 }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn() }) }));

const headerDirection = async (width: number, stackActionsBelow?: number) => {
  mockWidth = width;
  const { toJSON } = await render(
    <PageHeader title="Limpieza" actions={<Text>Nuevo</Text>} stackActionsBelow={stackActionsBelow} />
  );
  const root = toJSON() as unknown as { props: { style: ViewStyle } };
  return StyleSheet.flatten(root.props.style)?.flexDirection;
};

it('moves the actions below the title only under the given width', async () => {
  expect(await headerDirection(360, 480)).toBe('column');
  expect(await headerDirection(768, 480)).toBe('row');
  expect(await headerDirection(360)).toBe('row');
});
