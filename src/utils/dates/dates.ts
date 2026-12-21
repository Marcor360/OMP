import { Timestamp } from 'firebase/firestore';

import { getActiveLocale } from '@/src/i18n/active-locale';

type DateInput = Timestamp | Date | null | undefined;

const toDate = (input: DateInput): Date | null => {
  if (!input) return null;
  if (input instanceof Timestamp) return input.toDate();
  return input;
};

/** Formato: 15 ene. 2025 */
export const formatDate = (input: DateInput, locale = getActiveLocale()): string => {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleDateString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

/** Formato: 15 ene. 2025, 09:30 */
export const formatDateTime = (input: DateInput, locale = getActiveLocale()): string => {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** Formato: 09:30 */
export const formatTime = (input: DateInput, locale = getActiveLocale()): string => {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
};
/** ¿Ya pasó la fecha límite? */
export const isOverdue = (input: DateInput): boolean => {
  const date = toDate(input);
  if (!date) return false;
  return date < new Date();
};

/** Convierte Date a Timestamp de Firestore */
export const toTimestamp = (date: Date): Timestamp =>
  Timestamp.fromDate(date);
