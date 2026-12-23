import { BrandPalette } from '@/src/styles/palette';

/**
 * Los tonos de texto cumplen 4.5:1 (WCAG AA) sobre las superficies del tema y
 * sobre su propio tinte de insignia (`color + '22'`). Lo comprueba
 * `__tests__/app-colors.test.ts`; el azul de marca queda en `BrandPalette`.
 */
const light = {
  primary: '#1D56D8',
  onPrimary: BrandPalette.white,
  primaryDark: BrandPalette.deepBlue,
  primaryLight: '#3B82F6',

  secondary: '#374151',
  secondaryLight: '#4B5563',

  accent: '#60A5FA',

  backgroundDark: BrandPalette.lightBackground,
  backgroundMedium: '#EEF2FF',
  backgroundLight: BrandPalette.white,

  surface: BrandPalette.white,
  surfaceRaised: '#F3F4F6',
  surfaceBorder: '#E5E7EB',

  textPrimary: BrandPalette.darkGray,
  textSecondary: '#374151',
  textMuted: '#5B6270',
  textDisabled: '#646C7B',

  success: '#137536',
  successLight: '#DCFCE7',
  successDark: '#166534',

  warning: '#9A4708',
  warningLight: '#FEF3C7',
  warningDark: '#92400E',

  error: '#BE1B1B',
  errorLight: '#FEE2E2',
  errorDark: '#991B1B',

  info: '#1D56D8',
  infoLight: '#DBEAFE',
  infoDark: BrandPalette.deepBlue,

  roleAdmin: BrandPalette.deepBlue,
  roleSupervisor: '#0369A1',
  roleUser: '#137536',

  priorityLow: '#5B6270',
  priorityMedium: '#9A4708',
  priorityHigh: '#BE1B1B',
  priorityCritical: '#7C3AED',

  border: '#E5E7EB',
  divider: '#E5E7EB',

  overlay: 'rgba(17, 24, 39, 0.55)',

  tabActive: '#1D56D8',
  tabInactive: '#5B6270',
  tabBar: BrandPalette.white,
} as const;

const dark = {
  primary: '#60A5FA',
  onPrimary: '#0B1220',
  primaryDark: BrandPalette.primaryBlue,
  primaryLight: '#93C5FD',

  secondary: '#D1D5DB',
  secondaryLight: '#9CA3AF',

  accent: '#93C5FD',

  backgroundDark: '#030712',
  backgroundMedium: '#0B1220',
  backgroundLight: BrandPalette.darkGray,

  surface: BrandPalette.darkGray,
  surfaceRaised: '#1F2937',
  surfaceBorder: '#374151',

  textPrimary: '#F9FAFB',
  textSecondary: '#E5E7EB',
  textMuted: '#9CA3AF',
  textDisabled: '#949CAA',

  success: '#22C55E',
  successLight: 'rgba(34, 197, 94, 0.2)',
  successDark: '#15803D',

  warning: '#F59E0B',
  warningLight: 'rgba(245, 158, 11, 0.2)',
  warningDark: '#D97706',

  error: '#F87171',
  errorLight: 'rgba(248, 113, 113, 0.2)',
  errorDark: '#B91C1C',

  info: '#60A5FA',
  infoLight: 'rgba(96, 165, 250, 0.2)',
  infoDark: '#2563EB',

  roleAdmin: '#93C5FD',
  roleSupervisor: '#67E8F9',
  roleUser: '#86EFAC',

  priorityLow: '#9CA3AF',
  priorityMedium: '#F59E0B',
  priorityHigh: '#F87171',
  priorityCritical: '#A78BFA',

  border: '#374151',
  divider: '#1F2937',

  overlay: 'rgba(0, 0, 0, 0.7)',

  tabActive: '#93C5FD',
  tabInactive: '#94A3B8',
  tabBar: '#0F172A',
} as const;

export const AppColorSchemes = {
  light,
  dark,
} as const;

export type AppColorSchemeName = keyof typeof AppColorSchemes;
export type AppColors = (typeof AppColorSchemes)[AppColorSchemeName];

export function getAppColors(scheme: AppColorSchemeName): AppColors {
  return AppColorSchemes[scheme];
}

export type AppColor = keyof AppColors;
