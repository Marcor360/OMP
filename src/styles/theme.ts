
import { BrandPalette } from '@/src/styles/palette';

const tintColorLight = BrandPalette.primaryBlue;
const tintColorDark = '#93C5FD';

export const Colors = {
  light: {
    text: BrandPalette.darkGray,
    background: BrandPalette.lightBackground,
    tint: tintColorLight,
    icon: BrandPalette.mediumGray,
    tabIconDefault: BrandPalette.mediumGray,
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#F9FAFB',
    background: '#030712',
    tint: tintColorDark,
    icon: '#9CA3AF',
    tabIconDefault: '#6B7280',
    tabIconSelected: tintColorDark,
  },
} as const;