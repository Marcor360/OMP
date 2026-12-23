/**
 * Sistema de internacionalización (i18n) mínimo para OMP
 *
 * Soporta:
 * - Español (es) e Inglés (en)
 * - Persistencia en AsyncStorage
 * - Contexto React para acceso global
 * - Fallback a español si la traducción falta
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { en } from '@/src/i18n/locales/en';
import { es } from '@/src/i18n/locales/es';
import { getLocaleForLanguage, setActiveLocale } from '@/src/i18n/active-locale';
import { translate } from '@/src/i18n/translate';

export type SupportedLanguage = 'es' | 'en' | 'fr' | 'ar' | 'hi' | 'zh';

const LANGUAGE_STORAGE_KEY = '@omp/language';
const LANGUAGE_ONBOARDING_STORAGE_KEY = '@omp/language-onboarding-complete';
const DEFAULT_LANGUAGE: SupportedLanguage = 'es';

type Leaves<T> = T extends string
  ? ''
  : { [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaves<T[K]>}` }[keyof T & string];

export type AppTranslationKey = Leaves<import('@/src/i18n/locales/es').EsTranslations>;

export interface I18nContextType {
  language: SupportedLanguage;
  locale: string;
  setLanguage: (lang: SupportedLanguage) => Promise<void>;
  hasCompletedLanguageOnboarding: boolean;
  completeLanguageOnboarding: () => Promise<void>;
  t: (key: AppTranslationKey, vars?: Record<string, string | number>) => string;
  formatDate: (value: Date | number, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (value: Date | number, options?: Intl.DateTimeFormatOptions) => string;
  formatDateTime: (value: Date | number, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (
    value: number,
    currency?: string,
    options?: Omit<Intl.NumberFormatOptions, 'style' | 'currency'>
  ) => string;
  isReady: boolean;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

const isSupportedLanguage = (value: string | null): value is SupportedLanguage =>
  value === 'es' || value === 'en' || value === 'fr' || value === 'ar' || value === 'hi' || value === 'zh';

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(DEFAULT_LANGUAGE);
  const [hasCompletedLanguageOnboarding, setHasCompletedLanguageOnboarding] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const locale = useMemo(() => getLocaleForLanguage(language), [language]);

  useEffect(() => {
    setActiveLocale(language);
    // Los lectores de pantalla eligen la voz según el idioma de la página.
    if (Platform.OS === 'web') document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let isMounted = true;

    const loadLanguage = async () => {
      try {
        const [storedLanguage, storedOnboardingState] = await Promise.all([
          AsyncStorage.getItem(LANGUAGE_STORAGE_KEY),
          AsyncStorage.getItem(LANGUAGE_ONBOARDING_STORAGE_KEY),
        ]);

        if (isMounted && isSupportedLanguage(storedLanguage)) {
          setLanguageState(storedLanguage);
        }

        if (isMounted) {
          // Migration: if an old install already has saved language, skip onboarding.
          const shouldSkipOnboarding =
            storedOnboardingState === '1' || isSupportedLanguage(storedLanguage);
          setHasCompletedLanguageOnboarding(shouldSkipOnboarding);
        }
      } catch {
        // Keep default language on error
      } finally {
        if (isMounted) {
          setIsReady(true);
        }
      }
    };

    loadLanguage();

    return () => {
      isMounted = false;
    };
  }, []);

  const setLanguage = useCallback(async (lang: SupportedLanguage) => {
    setLanguageState(lang);

    try {
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore persistence errors, keep in-memory language
    }
  }, []);

  const completeLanguageOnboarding = useCallback(async () => {
    setHasCompletedLanguageOnboarding(true);

    try {
      await AsyncStorage.setItem(LANGUAGE_ONBOARDING_STORAGE_KEY, '1');
    } catch {
      // Ignore persistence errors, keep in-memory state
    }
  }, []);

  const t = useCallback(
    (key: AppTranslationKey, vars?: Record<string, string | number>): string => translate(language, key, vars),
    [language]
  );

  const formatters = useMemo(() => {
    const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();
    const numberFormatters = new Map<string, Intl.NumberFormat>();

    const getDateTimeFormatter = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
      const key = JSON.stringify(options);
      const cached = dateTimeFormatters.get(key);
      if (cached) return cached;
      const formatter = new Intl.DateTimeFormat(locale, options);
      dateTimeFormatters.set(key, formatter);
      return formatter;
    };

    const getNumberFormatter = (options: Intl.NumberFormatOptions): Intl.NumberFormat => {
      const key = JSON.stringify(options);
      const cached = numberFormatters.get(key);
      if (cached) return cached;
      const formatter = new Intl.NumberFormat(locale, options);
      numberFormatters.set(key, formatter);
      return formatter;
    };

    return {
      formatDate: (value: Date | number, options: Intl.DateTimeFormatOptions = {}) =>
        getDateTimeFormatter(options).format(value),
      formatTime: (value: Date | number, options: Intl.DateTimeFormatOptions = {}) =>
        getDateTimeFormatter({ hour: '2-digit', minute: '2-digit', ...options }).format(value),
      formatDateTime: (value: Date | number, options: Intl.DateTimeFormatOptions = {}) =>
        getDateTimeFormatter({
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          ...options,
        }).format(value),
      formatNumber: (value: number, options: Intl.NumberFormatOptions = {}) =>
        getNumberFormatter(options).format(value),
      formatCurrency: (
        value: number,
        currency = 'MXN',
        options: Omit<Intl.NumberFormatOptions, 'style' | 'currency'> = {}
      ) => getNumberFormatter({ style: 'currency', currency, ...options }).format(value),
    };
  }, [locale]);

  const value = useMemo(
    () => ({
      language,
      locale,
      setLanguage,
      hasCompletedLanguageOnboarding,
      completeLanguageOnboarding,
      t,
      ...formatters,
      isReady,
    }),
    [
      language,
      locale,
      setLanguage,
      hasCompletedLanguageOnboarding,
      completeLanguageOnboarding,
      t,
      formatters,
      isReady,
    ]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextType {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error('useI18n debe usarse dentro de I18nProvider');
  }

  return context;
}

export function useOptionalI18n() {
  return useContext(I18nContext);
}

export { es, en };
export type { EsTranslations } from '@/src/i18n/locales/es';
export type { EnTranslations } from '@/src/i18n/locales/en';
