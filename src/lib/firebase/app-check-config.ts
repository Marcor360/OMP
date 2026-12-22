export type AppCheckEnvironment = {
  recaptchaEnterpriseSiteKey?: string;
  recaptchaV3SiteKey?: string;
  nativeEnabled?: string;
};

export type AppCheckSetup =
  | { kind: 'disabled' }
  | { kind: 'recaptcha-enterprise' | 'recaptcha-v3'; siteKey: string }
  | { kind: 'play-integrity' };

const DISABLED: AppCheckSetup = { kind: 'disabled' };

/**
 * Decide qué atestación usa cada plataforma. Sin configuración explícita queda
 * desactivada. iOS todavía no tiene proveedor (docs/app-check-native-implementation.md).
 */
export const resolveAppCheckSetup = (platform: string, env: AppCheckEnvironment): AppCheckSetup => {
  if (platform === 'web') {
    const enterpriseKey = env.recaptchaEnterpriseSiteKey?.trim();
    if (enterpriseKey) return { kind: 'recaptcha-enterprise', siteKey: enterpriseKey };
    const v3Key = env.recaptchaV3SiteKey?.trim();
    return v3Key ? { kind: 'recaptcha-v3', siteKey: v3Key } : DISABLED;
  }
  if (platform === 'android' && env.nativeEnabled === '1') return { kind: 'play-integrity' };
  return DISABLED;
};
