import { type AppColor, AppColorSchemes, type AppColorSchemeName } from '@/src/styles/app-colors';

const AA_TEXT = 4.5;
const BADGE_TINT = 0x22 / 0xff;

type Rgb = [number, number, number];

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

const luminance = (color: Rgb): number => {
  const [r, g, b] = color.map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: Rgb, b: Rgb): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

const tint = (color: Rgb, surface: Rgb): Rgb =>
  color.map((value, i) => value * BADGE_TINT + surface[i] * (1 - BADGE_TINT)) as Rgb;

const SURFACES: AppColor[] = ['surface', 'surfaceRaised', 'backgroundDark', 'backgroundMedium'];
const TEXT: AppColor[] = ['textPrimary', 'textSecondary', 'textMuted', 'textDisabled', 'primary', 'success', 'warning', 'error'];
const BADGES: AppColor[] = [
  'primary', 'success', 'warning', 'error', 'info', 'textMuted',
  'roleAdmin', 'roleSupervisor', 'roleUser',
  'priorityLow', 'priorityMedium', 'priorityHigh', 'priorityCritical',
];

describe.each<AppColorSchemeName>(['light', 'dark'])('contraste del tema %s', (scheme) => {
  const colors = AppColorSchemes[scheme];

  it.each(TEXT)('%s se lee sobre todas las superficies', (token) => {
    for (const surface of SURFACES) {
      expect(contrast(toRgb(colors[token]), toRgb(colors[surface]))).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it.each(BADGES)('%s se lee sobre su propia insignia', (token) => {
    const color = toRgb(colors[token]);
    expect(contrast(color, tint(color, toRgb(colors.surface)))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('el texto de los botones se lee sobre sus fondos', () => {
    for (const background of ['primary', 'error'] as const) {
      expect(contrast(toRgb(colors.onPrimary), toRgb(colors[background]))).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });
});
