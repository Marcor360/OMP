import React, { useMemo, type ReactElement } from 'react';
import { FlatList, View, type FlatListProps, type StyleProp, type ViewStyle } from 'react-native';

import { useCardGrid, useContentColumn } from '@/src/components/layout/content-width';

interface CardGridListProps<Item> extends Omit<FlatListProps<Item[]>, 'data' | 'renderItem' | 'keyExtractor'> {
  data: readonly Item[];
  keyExtractor: (item: Item) => string;
  renderItem: (entry: { item: Item; index: number }) => ReactElement | null;
  minCardWidth: number;
  rowStyle?: StyleProp<ViewStyle>;
}

/**
 * Lista de tarjetas que pasa de una a varias columnas según el ancho.
 * Agrupa por filas en vez de usar `numColumns`: así girar la tableta o cambiar el
 * tamaño de la ventana no vuelve a montar la lista ni borra lo escrito en su encabezado.
 */
export function CardGridList<Item>({
  data, keyExtractor, renderItem, minCardWidth, rowStyle, contentContainerStyle, ...listProps
}: CardGridListProps<Item>) {
  const column = useContentColumn('list');
  const { columns, row, cell } = useCardGrid(minCardWidth);
  const rows = useMemo(() => {
    const result: Item[][] = [];
    for (let start = 0; start < data.length; start += columns) result.push(data.slice(start, start + columns));
    return result;
  }, [columns, data]);

  return (
    <FlatList
      {...listProps}
      data={rows}
      keyExtractor={([first]) => keyExtractor(first)}
      contentContainerStyle={[contentContainerStyle, column]}
      renderItem={({ item: cards, index: rowIndex }) => (
        <View style={rowStyle}>
          <View style={row}>
            {cards.map((item, position) => (
              <View key={keyExtractor(item)} style={cell}>
                {renderItem({ item, index: rowIndex * columns + position })}
              </View>
            ))}
          </View>
        </View>
      )}
    />
  );
}
