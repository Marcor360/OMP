import { meetingParts, readMeetingParts } from '../../shared/meeting-parts.js';
import { ALWAYS_MONTHLY_LIMIT, readMonthlyLimits, type MonthlyLimits } from '../../shared/monthly-limits.js';
import { participationRoles, presidesAt, readParticipation, type Participation } from '../../shared/participation.js';
import {
  importGenders,
  importParticipations,
  importRowName,
  type ImportParticipation,
  type UserImportEntry,
  type UserImportField,
  type UserImportRow,
} from '../../shared/user-import.js';
import { SERVICE_DEPARTMENT_LABELS } from '../constants.js';
import { splitDisplayName } from '../email.js';
import { normalizeRole, normalizeText, parseLegacyAssignmentLabel } from '../parsers.js';
import type { ServiceDepartment, ServicePosition, UserPrivileges } from '../types.js';

type Profile = Record<string, unknown>;

const splitFunction = (key: string): { position: ServicePosition; department?: ServiceDepartment } => {
  const [position, department] = key.split(':');
  return { position: position as ServicePosition, ...(department ? { department: department as ServiceDepartment } : {}) };
};

/** Coordinador y secretario no llevan departamento; los demas cargos lo exigen. */
export const isFunctionKey = (key: string): boolean => {
  const [position, department, ...rest] = key.split(':');
  if (rest.length > 0) return false;
  if (position === 'coordinador' || position === 'secretario') return department === '';
  return ['encargado', 'auxiliar', 'apoyo'].includes(position) && Object.keys(SERVICE_DEPARTMENT_LABELS).includes(department);
};

const readFunctionKey = (value: unknown): string[] => {
  const { position, department } = (value ?? {}) as { position?: string; department?: string };
  const key = `${position}:${department ?? ''}`;
  return isFunctionKey(key) ? [key] : [];
};

/** Tolera perfiles antiguos, que guardaban un solo cargo fuera de serviceAssignments. */
const readFunctions = (profile: Profile): string[] => {
  const stored = Array.isArray(profile.serviceAssignments) ? profile.serviceAssignments : [];
  if (stored.length > 0) return [...new Set(stored.flatMap(readFunctionKey))];
  const legacy = parseLegacyAssignmentLabel(normalizeText(profile.department));
  return readFunctionKey({
    position: profile.servicePosition ?? legacy.position,
    department: profile.serviceDepartment ?? legacy.department,
  });
};

/** Los nombres separados solo valen si forman el nombre visible: editar el perfil solo cambia este ultimo. */
const readNames = (profile: Profile) => {
  const names = {
    firstName: normalizeText(profile.firstName) ?? '',
    middleName: normalizeText(profile.middleName) ?? '',
    lastName: normalizeText(profile.lastName) ?? '',
    secondLastName: normalizeText(profile.secondLastName) ?? '',
  };
  const displayName = normalizeText(profile.displayName);
  if (!displayName || displayName === importRowName(names)) return names;
  const { firstName = '', lastName = '' } = splitDisplayName(displayName);
  return { firstName, middleName: '', lastName, secondLastName: '' };
};

const readPrivileges = (profile: Profile): UserPrivileges => ({
  isElder: profile.isElder === true,
  isMinisterialServant: profile.isMinisterialServant === true,
  ...(profile.privileges as UserPrivileges | undefined),
});

const participates = (profile: Participation, item: ImportParticipation): boolean => {
  if (item === 'chairmanMidweek') return presidesAt(profile, 'midweek');
  if (item === 'chairmanWeekend') return presidesAt(profile, 'weekend');
  return profile.roles.includes(item);
};

/** Perfil de Firestore como fila de la plantilla. */
export const toImportRow = (profile: Profile): UserImportRow => {
  const privileges = readPrivileges(profile);
  const participation = readParticipation(profile.participation);
  const parts = readMeetingParts(profile.meetingParts) ?? [];
  const limits = readMonthlyLimits(profile.monthlyLimits);
  return {
    status: profile.isActive === true ? 'active' : 'inactive',
    ...readNames(profile),
    phone: normalizeText(profile.phone) ?? '',
    gender: importGenders.find((gender) => gender === profile.gender) ?? '',
    role: normalizeRole(profile.role) ?? 'user',
    appointment: privileges.isElder ? 'elder' : privileges.isMinisterialServant ? 'ministerialServant' : 'none',
    pioneer: privileges.isRegularPioneer ? 'regular' : privileges.isAuxiliaryPioneer ? 'auxiliary' : 'none',
    functions: readFunctions(profile),
    monthlyLimit: participation?.monthlyLimit ?? null,
    once: participation?.once === true,
    participation: participation ? importParticipations.filter((item) => participates(participation, item)) : [],
    outgoingTalksLimit: limits?.outgoingTalks ?? ALWAYS_MONTHLY_LIMIT,
    meetingPartsLimit: limits?.meetingParts ?? ALWAYS_MONTHLY_LIMIT,
    meetingParts: meetingParts.filter((part) => parts.includes(part)),
  };
};

const toPrivileges = (row: UserImportRow): UserPrivileges => ({
  isElder: row.appointment === 'elder',
  isMinisterialServant: row.appointment === 'ministerialServant',
  isRegularPioneer: row.pioneer === 'regular',
  isAuxiliaryPioneer: row.pioneer === 'auxiliary',
});

const toParticipation = (row: UserImportRow, current?: unknown): Participation | undefined => {
  if (row.monthlyLimit === null) return undefined;
  const midweek = row.participation.includes('chairmanMidweek');
  const weekend = row.participation.includes('chairmanWeekend');
  const exhausted = row.once && readParticipation(current)?.exhausted === true;
  return {
    roles: participationRoles.filter((role) =>
      role === 'chairman' ? midweek || weekend : row.participation.includes(role)),
    monthlyLimit: row.monthlyLimit,
    ...(row.once ? { once: true } : {}),
    ...(exhausted ? { exhausted } : {}),
    ...(midweek !== weekend ? { chairmanOnly: midweek ? 'midweek' as const : 'weekend' as const } : {}),
  };
};

const toMonthlyLimits = (row: UserImportRow, includes: (field: 'outgoingTalksLimit' | 'meetingPartsLimit') => boolean): MonthlyLimits => ({
  ...(includes('outgoingTalksLimit') ? { outgoingTalks: row.outgoingTalksLimit } : {}),
  ...(includes('meetingPartsLimit') ? { meetingParts: row.meetingPartsLimit } : {}),
});

const toNames = (row: UserImportRow) => ({
  firstName: row.firstName,
  middleName: row.middleName,
  lastName: row.lastName,
  secondLastName: row.secondLastName,
});

/** Datos para createUserByAdmin, que vuelve a validarlos. */
export const toCreateData = ({ row, password }: UserImportEntry, congregationId: string): Record<string, unknown> => {
  const participation = toParticipation(row);
  const monthlyLimits = toMonthlyLimits(row, (field) => row[field] !== ALWAYS_MONTHLY_LIMIT);
  return {
    ...toNames(row),
    congregationId,
    password,
    phone: row.phone,
    gender: row.gender,
    role: row.role,
    isActive: row.status === 'active',
    privileges: toPrivileges(row),
    serviceAssignments: row.functions.map(splitFunction),
    ...(participation ? { participation } : {}),
    ...(Object.keys(monthlyLimits).length > 0 ? { monthlyLimits } : {}),
    meetingParts: row.meetingParts,
  };
};

const NAME_FIELDS = ['firstName', 'middleName', 'lastName', 'secondLastName'];
const PRIVILEGE_FIELDS = ['appointment', 'pioneer'];
const PARTICIPATION_FIELDS = ['monthlyLimit', 'once', 'participation'];
const LIMIT_FIELDS = ['outgoingTalksLimit', 'meetingPartsLimit'];

/** Datos para updateUserByAdmin: solo los grupos que cambiaron. */
export const toUpdateData = (row: UserImportRow, fields: UserImportField[], profile: Profile): Record<string, unknown> => {
  const changed = (group: string[]) => fields.some((field) => group.includes(field));
  return {
    ...(changed(['status']) ? { isActive: row.status === 'active' } : {}),
    ...(changed(NAME_FIELDS) ? { nameParts: toNames(row) } : {}),
    ...(changed(['phone']) ? { phone: row.phone } : {}),
    ...(changed(['gender']) ? { gender: row.gender } : {}),
    ...(changed(['role']) ? { role: row.role } : {}),
    ...(changed(PRIVILEGE_FIELDS) ? { privileges: toPrivileges(row) } : {}),
    ...(changed(['functions']) ? { serviceAssignments: row.functions.map(splitFunction) } : {}),
    ...(changed(PARTICIPATION_FIELDS) ? { participation: toParticipation(row, profile.participation) } : {}),
    ...(changed(LIMIT_FIELDS) ? { monthlyLimits: toMonthlyLimits(row, (field) => changed([field])) } : {}),
    ...(changed(['meetingParts']) ? { meetingParts: row.meetingParts } : {}),
  };
};
