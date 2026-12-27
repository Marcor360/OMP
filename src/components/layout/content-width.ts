import { createContext, useMemo } from 'react';
import { useWindowDimensions, type ViewStyle } from 'react-native';

/** `form`: formularios y ajustes. `detail`: fichas y lectura. `list`: tableros y tarjetas. */
export type ContentWidth = 'form' | 'detail' | 'list';

export const CONTENT_PADDING = 16;
const FORM_MAX_WIDTH = 800;
const DETAIL_MAX_WIDTH = 1040;
const LIST_MAX_WIDTH = 1600;
const LIST_HUGE_MAX_WIDTH = 2400;
const LIST_HUGE_RATIO = 0.75;
const GRID_GAP = 10;

export const getContentMaxWidth = (kind: ContentWidth, windowWidth: number): number => {
  if (kind === 'form') return FORM_MAX_WIDTH;
  if (kind === 'detail') return DETAIL_MAX_WIDTH;
  // En monitores muy anchos la lista sigue creciendo, sin llegar nunca a los bordes.
  return Math.min(LIST_HUGE_MAX_WIDTH, Math.max(LIST_MAX_WIDTH, Math.round(windowWidth * LIST_HUGE_RATIO)));
};

export const getGridColumns = (windowWidth: number, minCardWidth: number, kind: ContentWidth = 'list'): number => {
  const available = Math.min(windowWidth, getContentMaxWidth(kind, windowWidth)) - CONTENT_PADDING * 2;
  return Math.max(1, Math.floor((available + GRID_GAP) / (minCardWidth + GRID_GAP)));
};

/** Columna centrada para el contenedor de contenido de una pantalla. */
export const useContentColumn = (kind: ContentWidth): ViewStyle => {
  const { width } = useWindowDimensions();
  const maxWidth = getContentMaxWidth(kind, width);
  return useMemo(() => ({ width: '100%', maxWidth, alignSelf: 'center' }), [maxWidth]);
};

export interface CardGrid {
  columns: number;
  /** Fila de tarjetas. En una lista plana sirve como `columnWrapperStyle`. */
  row: ViewStyle;
  cell: ViewStyle;
}

/** Reparte tarjetas en tantas columnas como quepan; en teléfono queda una sola. */
export const useCardGrid = (minCardWidth: number, kind: ContentWidth = 'list'): CardGrid => {
  const { width } = useWindowDimensions();
  const columns = getGridColumns(width, minCardWidth, kind);
  return useMemo(() => ({
    columns,
    row: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -GRID_GAP / 2, rowGap: GRID_GAP },
    cell: { width: `${100 / columns}%`, paddingHorizontal: GRID_GAP / 2 },
  }), [columns]);
};

interface ContentLayout {
  width: ContentWidth;
  /** La pantalla ya da margen lateral, así que el encabezado no lo repite. */
  padded: boolean;
}

export const ContentLayoutContext = createContext<ContentLayout>({ width: 'list', padded: false });
