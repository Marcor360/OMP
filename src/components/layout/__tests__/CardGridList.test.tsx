import { useEffect } from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';

import { CardGridList } from '@/src/components/layout/CardGridList';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
}));

it('keeps the order, the index and the header mounted when the columns change', async () => {
  const onMount = jest.fn();
  const Header = () => {
    useEffect(onMount, []);
    return null;
  };
  const list = () => (
    <CardGridList
      data={['a', 'b', 'c']}
      keyExtractor={(item) => item}
      minCardWidth={360}
      ListHeaderComponent={<Header />}
      renderItem={({ item, index }) => <Text>{`${index}:${item}`}</Text>}
    />
  );
  const { getAllByText, rerender } = await render(list());
  const labels = () => getAllByText(/:/).map((node) => node.props.children);
  expect(labels()).toEqual(['0:a', '1:b', '2:c']);

  mockWidth = 1024;
  await rerender(list());
  expect(labels()).toEqual(['0:a', '1:b', '2:c']);
  expect(onMount).toHaveBeenCalledTimes(1);
});
