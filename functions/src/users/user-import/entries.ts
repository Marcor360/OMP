import { HttpsError } from 'firebase-functions/v2/https';

import { meetingParts } from '../../shared/meeting-parts.js';
import { ALWAYS_MONTHLY_LIMIT } from '../../shared/monthly-limits.js';
import {
  importAppointments,
  importGenders,
  importParticipations,
  importPioneers,
  importRoles,
  importStatuses,
  MAX_IMPORT_ENTRIES,
  type UserImportEntry,
  type UserImportRow,
} from '../../shared/user-import.js';
import { isFunctionKey } from './rows.js';

const MAX_TEXT_LENGTH = 200;
const MAX_FUNCTIONS = 20;

const invalid = (): HttpsError =>
  new HttpsError('invalid-argument', 'La plantilla de usuarios no es válida. Descárgala de nuevo.');

const asRecord = (value: unknown): Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
};

const readText = (value: unknown): string => {
  if (typeof value !== 'string' || value.length > MAX_TEXT_LENGTH) throw invalid();
  return value.trim().replace(/\s+/g, ' ');
};

const readOption = <T extends string>(value: unknown, options: readonly T[]): T => {
  const option = options.find((item) => item === value);
  if (option === undefined) throw invalid();
  return option;
};

const readOptions = <T extends string>(value: unknown, options: readonly T[]): T[] => {
  if (!Array.isArray(value) || value.some((item) => !options.includes(item))) throw invalid();
  return options.filter((option) => value.includes(option));
};

const readFunctions = (value: unknown): string[] => {
  if (!Array.isArray(value) || value.length > MAX_FUNCTIONS) throw invalid();
  const keys = value.map(readText);
  if (!keys.every(isFunctionKey)) throw invalid();
  return [...new Set(keys)];
};

const readMonthlyLimit = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > ALWAYS_MONTHLY_LIMIT) throw invalid();
  return value;
};

const parseRow = (value: unknown): UserImportRow => {
  const row = asRecord(value);
  return {
    status: readOption(row.status, importStatuses),
    firstName: readText(row.firstName),
    middleName: readText(row.middleName),
    lastName: readText(row.lastName),
    secondLastName: readText(row.secondLastName),
    phone: readText(row.phone),
    gender: readOption(row.gender, ['', ...importGenders]),
    role: readOption(row.role, importRoles),
    appointment: readOption(row.appointment, importAppointments),
    pioneer: readOption(row.pioneer, importPioneers),
    functions: readFunctions(row.functions),
    monthlyLimit: row.monthlyLimit === null ? null : readMonthlyLimit(row.monthlyLimit),
    once: row.once === true,
    participation: readOptions(row.participation, importParticipations),
    outgoingTalksLimit: readMonthlyLimit(row.outgoingTalksLimit),
    meetingPartsLimit: readMonthlyLimit(row.meetingPartsLimit),
    meetingParts: readOptions(row.meetingParts, meetingParts),
  };
};

const parseEntry = (value: unknown): UserImportEntry => {
  const entry = asRecord(value);
  if (typeof entry.line !== 'number' || !Number.isInteger(entry.line)) throw invalid();
  const uid = entry.uid === undefined ? '' : readText(entry.uid);
  if (uid.includes('/')) throw invalid();
  if (entry.password !== undefined && (typeof entry.password !== 'string' || entry.password.length > MAX_TEXT_LENGTH)) throw invalid();
  return {
    line: entry.line,
    ...(uid ? { uid } : {}),
    ...(entry.password ? { password: (entry.password as string).trim() } : {}),
    row: parseRow(entry.row),
    ...(entry.base !== undefined ? { base: parseRow(entry.base) } : {}),
  };
};

export const parseImportEntries = (value: unknown, maxEntries = MAX_IMPORT_ENTRIES): UserImportEntry[] => {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxEntries) throw invalid();
  return value.map(parseEntry);
};
