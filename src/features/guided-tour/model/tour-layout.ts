export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Insets = { top: number; right: number; bottom: number; left: number };

export const TOUR_CARD_MAX_WIDTH = 400;
export const TOUR_CARD_MARGIN = 12;
const TARGET_PADDING = 6;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

/** Zona iluminada: el elemento con un margen, sin salir de la pantalla. */
export function getSpotlight(target: Rect, viewport: Size): Rect {
  const left = clamp(target.x - TARGET_PADDING, 0, viewport.width);
  const top = clamp(target.y - TARGET_PADDING, 0, viewport.height);
  const right = clamp(target.x + target.width + TARGET_PADDING, left, viewport.width);
  const bottom = clamp(target.y + target.height + TARGET_PADDING, top, viewport.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export const isVisibleIn = (rect: Rect, viewport: Size): boolean => {
  const { width, height } = getSpotlight(rect, viewport);
  return width > TARGET_PADDING * 2 && height > TARGET_PADDING * 2;
};

/**
 * Coloca la tarjeta donde no tape el elemento: debajo, arriba o a un lado. Si no
 * cabe, se acopla al borde con más espacio. Siempre queda dentro de la pantalla.
 */
export function placeTourCard(
  target: Rect | null,
  card: Size,
  viewport: Size,
  insets: Insets
): { left: number; top: number } {
  const minLeft = insets.left + TOUR_CARD_MARGIN;
  const minTop = insets.top + TOUR_CARD_MARGIN;
  const maxLeft = viewport.width - insets.right - TOUR_CARD_MARGIN - card.width;
  const maxTop = viewport.height - insets.bottom - TOUR_CARD_MARGIN - card.height;
  const position = (left: number, top: number) => ({
    left: clamp(left, minLeft, maxLeft),
    top: clamp(top, minTop, maxTop),
  });

  if (!target) {
    return position((viewport.width - card.width) / 2, (viewport.height - card.height) / 2);
  }

  const spot = getSpotlight(target, viewport);
  const centeredLeft = spot.x + spot.width / 2 - card.width / 2;
  const below = spot.y + spot.height + TOUR_CARD_MARGIN;
  const above = spot.y - TOUR_CARD_MARGIN - card.height;
  if (below <= maxTop) return position(centeredLeft, below);
  if (above >= minTop) return position(centeredLeft, above);

  const after = spot.x + spot.width + TOUR_CARD_MARGIN;
  const before = spot.x - TOUR_CARD_MARGIN - card.width;
  if (after <= maxLeft) return position(after, spot.y);
  if (before >= minLeft) return position(before, spot.y);

  const spaceBelow = viewport.height - (spot.y + spot.height);
  return position(centeredLeft, spaceBelow >= spot.y ? maxTop : minTop);
}
