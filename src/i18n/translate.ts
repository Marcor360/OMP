import type { AppTranslationKey, SupportedLanguage } from '@/src/i18n/index';
import { getActiveLanguage } from '@/src/i18n/active-locale';
import { interpolate } from '@/src/i18n/interpolate';
import { ar } from '@/src/i18n/locales/ar';
import { en } from '@/src/i18n/locales/en';
import { es } from '@/src/i18n/locales/es';
import { fr } from '@/src/i18n/locales/fr';
import { hi } from '@/src/i18n/locales/hi';
import { zh } from '@/src/i18n/locales/zh';

type TranslationVars = Record<string, string | number>;

const translations: Record<SupportedLanguage, object> = { es, en, fr, ar, hi, zh };

const getNestedValue = (catalog: object, path: string): unknown =>
  path.split('.').reduce<unknown>(
    (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
    catalog
  );

const findMessage = (language: SupportedLanguage, key: string): string | undefined => {
  const catalog = translations[language];
  const value = (catalog as Record<string, unknown>)[key] ?? getNestedValue(catalog, key);
  if (typeof value === 'string') return value;
  return language === 'en' ? undefined : findMessage('en', key);
};

/** Con vars.count distinto de 1 prueba primero la clave con sufijo _plural. */
export const translate = (language: SupportedLanguage, key: AppTranslationKey, vars?: TranslationVars): string => {
  const isPlural = typeof vars?.count === 'number' && vars.count !== 1;
  const message = (isPlural ? findMessage(language, `${key}_plural`) : undefined) ?? findMessage(language, key);
  if (message === undefined) return key;
  return vars ? interpolate(message, vars) : message;
};

/** Para código fuera de I18nProvider, como la pantalla de error de la raíz. */
export const translateActive = (key: AppTranslationKey, vars?: TranslationVars): string =>
  translate(getActiveLanguage(), key, vars);
