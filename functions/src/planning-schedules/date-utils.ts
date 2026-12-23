import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { addDaysToDateKey } from '../shared/planning-meetings.js';

export const parseDateKey = (value: string): Date | null => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const [, yearRaw, monthRaw, dayRaw] = match;
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);
  const parsed = new Date(year, month - 1, day);
  parsed.setHours(0, 0, 0, 0);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
    ? parsed
    : null;
};

export const dayRange = (dateKey: string): { start: Timestamp; end: Timestamp } => {
  const start = parseDateKey(dateKey);
  if (!start) throw new HttpsError('invalid-argument', 'Fecha de schedule invalida.');
  const end = new Date(start);
  end.setHours(23, 59, 59, 999);
  return { start: Timestamp.fromDate(start), end: Timestamp.fromDate(end) };
};

export const formatDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Fecha YYYY-MM-DD de un instante en una zona horaria. */
export const zonedDateKey = (date: Date, timeZone: string): string => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return `${read('year')}-${read('month')}-${read('day')}`;
};

const zoneOffsetMs = (date: Date, timeZone: string): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'), read('second'))
    - date.getTime();
};

const zonedMidnight = (dateKey: string, timeZone: string): Date => {
  const guess = new Date(`${dateKey}T00:00:00.000Z`);
  const first = new Date(guess.getTime() - zoneOffsetMs(guess, timeZone));
  // Segunda pasada por si hubo cambio de horario entre ambos instantes.
  return new Date(guess.getTime() - zoneOffsetMs(first, timeZone));
};

export const zonedDayRange = (dateKey: string, timeZone: string): { start: Timestamp; end: Timestamp } => {
  if (!parseDateKey(dateKey)) throw new HttpsError('invalid-argument', 'Fecha de schedule invalida.');
  const nextDay = zonedMidnight(addDaysToDateKey(dateKey, 1), timeZone);
  return {
    start: Timestamp.fromDate(zonedMidnight(dateKey, timeZone)),
    end: Timestamp.fromMillis(nextDay.getTime() - 1),
  };
};

export const resolveTimeZone = (value: unknown, fallback: string): string => {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value.trim() }).resolvedOptions().timeZone;
  } catch {
    return fallback;
  }
};
