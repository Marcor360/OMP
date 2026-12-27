/** Hoja carta en puntos, sin márgenes ni encabezado, con holgura para nombres más largos de lo previsto. */
const PAGE_WIDTH = 544;
const PAGE_HEIGHT = 628;
const LINE_HEIGHT = 1.22;
const CHARACTER_WIDTH = 0.53;
const FONT_STEP = 0.25;
const MAX_PADDING = 1.15;

export type FittedSize = {
  /** Tamaño de letra en puntos. */
  fontSize: number;
  /** Espacio arriba y abajo de cada fila, en puntos. */
  padding: number;
};

type FitOptions = {
  rows: number;
  /** Renglones que ocupan todas las filas con ese tamaño de letra. */
  countLines: (fontSize: number) => number;
  min: number;
  max: number;
  /** Relleno mínimo de cada fila, relativo a la letra. */
  minPadding?: number;
};

/** Renglones que necesita un texto en una columna de ese ancho (0 a 1, relativo a la hoja). */
export const estimateLines = (text: string, widthRatio: number, fontSize: number): number =>
  Math.max(1, Math.ceil((text.length * CHARACTER_WIDTH * fontSize) / (PAGE_WIDTH * widthRatio)));

/**
 * La letra más grande con la que todo cabe en una hoja. El espacio que sobra se reparte entre las filas;
 * si no cabe ni con la mínima, el documento continúa en otra hoja.
 */
export const fitPage = ({ rows, countLines, min, max, minPadding = 0.12 }: FitOptions): FittedSize => {
  const textHeight = (fontSize: number) => countLines(fontSize) * fontSize * LINE_HEIGHT;
  const fits = (fontSize: number) => textHeight(fontSize) + rows * 2 * minPadding * fontSize <= PAGE_HEIGHT;

  let fontSize = max;
  while (fontSize > min && !fits(fontSize)) fontSize -= FONT_STEP;

  const spare = (PAGE_HEIGHT - textHeight(fontSize)) / (Math.max(rows, 1) * 2);
  const padding = Math.min(Math.max(spare, minPadding * fontSize), MAX_PADDING * fontSize);
  return { fontSize, padding: Math.round(padding * 100) / 100 };
};
