export const AREA_GAP = 16;
const MIN_AREA_WIDTH = 320;
const MAX_AREA_WIDTH = 460;
const MAX_COLUMNS = 6;

/** Columnas que caben sin apretar las tarjetas; con letra grande del sistema caben menos. */
export const getAreaColumns = (availableWidth: number, areaCount: number, fontScale = 1): number => {
  const minWidth = MIN_AREA_WIDTH * Math.max(1, fontScale);
  const fitting = Math.floor((availableWidth + AREA_GAP) / (minWidth + AREA_GAP));
  return Math.max(1, Math.min(fitting, areaCount, MAX_COLUMNS));
};

export const getAreaGridMaxWidth = (columns: number): number =>
  columns * MAX_AREA_WIDTH + (columns - 1) * AREA_GAP;

export const splitInRows = <T>(items: readonly T[], columns: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / columns) }, (_, row) =>
    items.slice(row * columns, (row + 1) * columns)
  );
