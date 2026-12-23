import {
  getSpotlight, isVisibleIn, placeTourCard, TOUR_CARD_MARGIN, type Rect,
} from '@/src/features/guided-tour/model/tour-layout';

const insets = { top: 0, right: 0, bottom: 0, left: 0 };
const phone = { width: 320, height: 568 };
const desktop = { width: 1280, height: 720 };

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

it.each([
  ['top', { x: 20, y: 20, width: 280, height: 60 }],
  ['bottom', { x: 20, y: 480, width: 280, height: 60 }],
])('does not cover an element at the %s of a small phone', (_, target) => {
  const card = { width: 296, height: 240 };
  const { left, top } = placeTourCard(target, card, phone, insets);
  expect(overlaps({ x: left, y: top, ...card }, target)).toBe(false);
});

it('uses the side when there is no room above or below', () => {
  const target = { x: 40, y: 40, width: 300, height: 640 };
  const card = { width: 400, height: 260 };
  const { left, top } = placeTourCard(target, card, desktop, insets);
  expect(overlaps({ x: left, y: top, ...card }, target)).toBe(false);
});

it('stays inside the screen with a huge element and respects the insets', () => {
  const card = { width: 296, height: 300 };
  const { left, top } = placeTourCard(
    { x: 0, y: -200, width: 320, height: 2000 }, card, phone, { ...insets, top: 40, bottom: 30 }
  );
  expect(left).toBeGreaterThanOrEqual(TOUR_CARD_MARGIN);
  expect(top).toBeGreaterThanOrEqual(40 + TOUR_CARD_MARGIN);
  expect(top + card.height).toBeLessThanOrEqual(phone.height - 30 - TOUR_CARD_MARGIN);
});

it('centers the card without an element', () => {
  expect(placeTourCard(null, { width: 400, height: 200 }, desktop, insets)).toEqual({ left: 440, top: 260 });
});

it('limits the spotlight to the screen and detects hidden elements', () => {
  expect(getSpotlight({ x: -10, y: 10, width: 400, height: 20 }, phone)).toEqual({ x: 0, y: 4, width: 320, height: 32 });
  expect(isVisibleIn({ x: 10, y: 900, width: 50, height: 50 }, phone)).toBe(false);
});
