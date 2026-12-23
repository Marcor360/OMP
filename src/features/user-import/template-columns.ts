import { meetingParts, type MeetingPart } from '@/functions/src/shared/meeting-parts';
import { ALWAYS_MONTHLY_LIMIT } from '@/functions/src/shared/monthly-limits';
import {
  importAppointments,
  importGenders,
  importParticipations,
  importPioneers,
  importRoles,
  importStatuses,
  type ImportParticipation,
  type UserImportField,
  type UserImportRow,
} from '@/functions/src/shared/user-import';
import type { AppTranslationKey, I18nContextType } from '@/src/i18n/index';
import { USER_SERVICE_DEPARTMENTS, type UserServiceDepartment, type UserServicePosition } from '@/src/types/user';
import { getServiceAssignmentLabel } from '@/src/utils/users/user-labels';

export type Translate = I18nContextType['t'];
export type OptionLabels<T extends string = string> = Record<T, AppTranslationKey>;

const MIN_FUNCTION_COLUMNS = 3;
const SUGGESTED_LIMITS = [1, 2, 3, 4, 5, 6, 7, 8];

export const STATUS_LABELS = {
  active: 'users.import.status.active',
  inactive: 'users.import.status.inactive',
  delete: 'users.import.status.delete',
} as const satisfies OptionLabels<UserImportRow['status']>;
export const ROLE_LABELS = {
  admin: 'role.admin', supervisor: 'role.supervisor', user: 'role.user',
} as const satisfies OptionLabels<UserImportRow['role']>;
export const GENDER_LABELS = {
  masculino: 'users.gender.male', femenino: 'users.gender.female',
} as const satisfies OptionLabels<typeof importGenders[number]>;
export const APPOINTMENT_LABELS = {
  none: 'users.import.none', elder: 'privilege.elder', ministerialServant: 'privilege.ministerialServant',
} as const satisfies OptionLabels<UserImportRow['appointment']>;
export const PIONEER_LABELS = {
  none: 'users.import.none', regular: 'privilege.regularPioneer', auxiliary: 'privilege.auxiliaryPioneer',
} as const satisfies OptionLabels<UserImportRow['pioneer']>;
export const YES_NO_LABELS = { yes: 'users.import.yes', no: 'users.import.no' } as const satisfies OptionLabels;
export const ALWAYS_LABELS = { always: 'users.import.always' } as const satisfies OptionLabels;

const PARTICIPATION_LABELS = {
  chairmanMidweek: 'hospitality.chairmanAt.midweek',
  chairmanWeekend: 'hospitality.chairmanAt.weekend',
  microphone: 'hospitality.participationRoles.microphone',
  attendant: 'hospitality.participationRoles.attendant',
  audioVideo: 'hospitality.participationRoles.audioVideo',
  watchtowerReader: 'hospitality.participationRoles.watchtowerReader',
  midweekBibleStudyReader: 'hospitality.participationRoles.midweekBibleStudyReader',
  speaker: 'hospitality.participationRoles.speaker',
  cleaning: 'hospitality.participationRoles.cleaning',
} as const satisfies OptionLabels<ImportParticipation>;
const partLabel = (part: MeetingPart): AppTranslationKey => `assignments.parts.names.${part}`;

/** Cargos que ofrece el formulario de usuarios. */
export const FUNCTION_KEYS: readonly string[] = [
  'coordinador:',
  'secretario:',
  ...(['encargado', 'auxiliar'] as const).flatMap((position) =>
    USER_SERVICE_DEPARTMENTS.map((department) => `${position}:${department}`)),
];

export const functionLabel = (key: string, t: Translate): string => {
  const [position, department] = key.split(':');
  return getServiceAssignmentLabel(
    { position: position as UserServicePosition, department: (department || undefined) as UserServiceDepartment | undefined }, t
  );
};

const FIELD_LABELS = {
  uid: 'users.import.column.id',
  password: 'users.import.column.password',
  status: 'users.import.column.status',
  firstName: 'users.import.column.firstName',
  middleName: 'users.form.middleName',
  lastName: 'users.import.column.lastName',
  secondLastName: 'users.form.secondLastName',
  phone: 'users.form.phone',
  gender: 'users.import.column.gender',
  role: 'users.form.role',
  appointment: 'users.import.column.appointment',
  pioneer: 'users.import.column.pioneer',
  functions: 'users.import.column.functions',
  monthlyLimit: 'hospitality.monthlyLimit',
  once: 'hospitality.once',
  participation: 'users.import.column.participation',
  outgoingTalksLimit: 'hospitality.talksMonthlyLimit',
  meetingPartsLimit: 'assignments.parts.monthlyLimit',
  meetingParts: 'users.import.column.meetingParts',
} as const satisfies OptionLabels<UserImportField | 'uid' | 'password'>;

export const fieldLabel = (field: UserImportField | 'uid' | 'password', t: Translate): string => t(FIELD_LABELS[field]);

export interface TemplateColumn {
  /** Identificador estable, escrito en una fila oculta: al leer no importan el idioma ni el orden. */
  key: string;
  label: string;
  /** Indice en headerColors. */
  group: number;
  width: number;
  options?: string[];
  write: (row: UserImportRow) => string;
}

const optionTexts = <T extends string>(keys: readonly T[], labels: OptionLabels<T>, t: Translate): string[] =>
  keys.map((key) => t(labels[key]));

export const monthlyLimitText = (limit: number | null, t: Translate): string => {
  if (limit === null) return '';
  return limit === ALWAYS_MONTHLY_LIMIT ? t(ALWAYS_LABELS.always) : String(limit);
};

export const buildTemplateColumns = (t: Translate, rows: UserImportRow[]): TemplateColumn[] => {
  const yesNo = [t(YES_NO_LABELS.yes), t(YES_NO_LABELS.no)];
  const writeYesNo = (value: boolean) => yesNo[value ? 0 : 1];
  const functionColumns = Math.max(MIN_FUNCTION_COLUMNS, ...rows.map(({ functions }) => functions.length));
  const text = (field: 'firstName' | 'middleName' | 'lastName' | 'secondLastName' | 'phone', group: number): TemplateColumn =>
    ({ key: field, label: fieldLabel(field, t), group, width: 18, write: (row) => row[field] });

  const limits = [...SUGGESTED_LIMITS.map(String), t(ALWAYS_LABELS.always)];
  const limit = (field: 'monthlyLimit' | 'outgoingTalksLimit' | 'meetingPartsLimit', group: number): TemplateColumn =>
    ({ key: field, label: fieldLabel(field, t), group, width: 22, options: limits, write: (row) => monthlyLimitText(row[field], t) });

  return [
    { key: 'uid', label: fieldLabel('uid', t), group: 0, width: 16, write: () => '' },
    { key: 'status', label: fieldLabel('status', t), group: 0, width: 12, options: optionTexts(importStatuses, STATUS_LABELS, t), write: (row) => t(STATUS_LABELS[row.status]) },
    text('firstName', 0),
    text('middleName', 0),
    text('lastName', 0),
    text('secondLastName', 0),
    text('phone', 0),
    { key: 'gender', label: fieldLabel('gender', t), group: 0, width: 13, options: optionTexts(importGenders, GENDER_LABELS, t), write: (row) => (row.gender ? t(GENDER_LABELS[row.gender]) : '') },
    { key: 'role', label: fieldLabel('role', t), group: 1, width: 15, options: optionTexts(importRoles, ROLE_LABELS, t), write: (row) => t(ROLE_LABELS[row.role]) },
    { key: 'password', label: fieldLabel('password', t), group: 1, width: 20, write: () => '' },
    { key: 'appointment', label: fieldLabel('appointment', t), group: 2, width: 18, options: optionTexts(importAppointments, APPOINTMENT_LABELS, t), write: (row) => t(APPOINTMENT_LABELS[row.appointment]) },
    { key: 'pioneer', label: fieldLabel('pioneer', t), group: 2, width: 18, options: optionTexts(importPioneers, PIONEER_LABELS, t), write: (row) => t(PIONEER_LABELS[row.pioneer]) },
    ...Array.from({ length: functionColumns }, (_item, index): TemplateColumn => ({
      key: `functions.${index}`,
      label: t('users.import.column.function', { number: index + 1 }),
      group: 2,
      width: 28,
      options: FUNCTION_KEYS.map((key) => functionLabel(key, t)),
      write: (row) => (row.functions[index] ? functionLabel(row.functions[index], t) : ''),
    })),
    limit('monthlyLimit', 3),
    limit('outgoingTalksLimit', 3),
    { key: 'once', label: fieldLabel('once', t), group: 3, width: 16, options: yesNo, write: (row) => writeYesNo(row.once) },
    ...importParticipations.map((item): TemplateColumn => ({
      key: `participation.${item}`, label: t(PARTICIPATION_LABELS[item]), group: 3, width: 15, options: yesNo,
      write: (row) => writeYesNo(row.participation.includes(item)),
    })),
    limit('meetingPartsLimit', 4),
    ...meetingParts.map((part): TemplateColumn => ({
      key: `meetingParts.${part}`, label: t(partLabel(part)), group: 4, width: 17, options: yesNo,
      write: (row) => writeYesNo(row.meetingParts.includes(part)),
    })),
  ];
};

/** Valor de una fila tal como se muestra en la revision de cambios. */
export const formatImportValue = (field: UserImportField, value: UserImportRow[UserImportField], t: Translate): string => {
  const row = { [field]: value } as unknown as UserImportRow;
  const texts: Partial<Record<UserImportField, () => string>> = {
    status: () => t(STATUS_LABELS[row.status]),
    role: () => t(ROLE_LABELS[row.role]),
    gender: () => (row.gender ? t(GENDER_LABELS[row.gender]) : ''),
    appointment: () => t(APPOINTMENT_LABELS[row.appointment]),
    pioneer: () => t(PIONEER_LABELS[row.pioneer]),
    functions: () => row.functions.map((key) => functionLabel(key, t)).join(', '),
    monthlyLimit: () => monthlyLimitText(row.monthlyLimit, t),
    outgoingTalksLimit: () => monthlyLimitText(row.outgoingTalksLimit, t),
    meetingPartsLimit: () => monthlyLimitText(row.meetingPartsLimit, t),
    once: () => t(row.once ? YES_NO_LABELS.yes : YES_NO_LABELS.no),
    participation: () => row.participation.map((item) => t(PARTICIPATION_LABELS[item])).join(', '),
    meetingParts: () => row.meetingParts.map((part) => t(partLabel(part))).join(', '),
  };
  return (texts[field]?.() ?? String(value)) || t('users.import.empty');
};
