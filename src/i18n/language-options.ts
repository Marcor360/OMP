import type { AppTranslationKey, SupportedLanguage } from '@/src/i18n/index';

export type LanguageOption = {
  code: SupportedLanguage;
  nativeName: string;
  labelKey: AppTranslationKey;
};

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'es', nativeName: 'Español', labelKey: 'language.option.es' },
  { code: 'en', nativeName: 'English', labelKey: 'language.option.en' },
  { code: 'fr', nativeName: 'Français', labelKey: 'language.option.fr' },
  { code: 'ar', nativeName: 'العربية', labelKey: 'language.option.ar' },
  { code: 'hi', nativeName: 'हिन्दी', labelKey: 'language.option.hi' },
  { code: 'zh', nativeName: '中文', labelKey: 'language.option.zh' },
];

export const LANGUAGE_DISPLAY_NAME: Record<SupportedLanguage, string> = {
  es: 'Español',
  en: 'English',
  fr: 'Français',
  ar: 'العربية',
  hi: 'हिन्दी',
  zh: '中文',
};
