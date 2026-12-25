/**
 * Directorio de personas: la vista minima de un usuario que necesitan los
 * selectores de los modulos (reuniones, asignaciones, limpieza, acomodadores y
 * predicacion). PURO: prohibido importar firebase, firebase-admin o react-native.
 *
 * El perfil completo (correo, telefono, permisos, cargos, auditoria) queda
 * reservado a quien puede ver el modulo de Usuarios; ver canViewFullUserProfiles()
 * en functions/src/users/authorization.ts.
 */
import { getPermissionsFromServiceAssignments, mergePermissions } from './derived-permissions.js';
import type { ServiceAssignmentLike, UserPermissions } from './derived-permissions.js';
import { hasPermission } from './permissions.js';

export type PeopleDirectoryRequester = {
  permissions?: UserPermissions;
  derivedPermissions?: UserPermissions;
  servicePosition?: string;
  serviceDepartment?: string;
  serviceAssignments?: ServiceAssignmentLike[];
};

export type PeopleDirectoryEntry = Record<string, unknown> & { uid: string };

// Lista cerrada: un campo nuevo en /users no llega al directorio por omision.
export const PEOPLE_DIRECTORY_FIELDS = [
  'congregationId',
  'isActive',
  'active',
  'status',
  'privileges',
  'isElder',
  'isMinisterialServant',
  'participation',
  'meetingParts',
  'monthlyLimits',
  'cleaningEligible',
  'cleaningGroupId',
  'cleaningGroupName',
] as const;

const UNNAMED_PERSON_LABEL = 'Usuario';

const trimmedText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

// Nunca recurre al correo como nombre: eso lo volveria a exponer.
export const resolveDirectoryDisplayName = (data: Record<string, unknown>): string =>
  trimmedText(data.displayName) ||
  [data.firstName, data.lastName].map(trimmedText).filter(Boolean).join(' ') ||
  UNNAMED_PERSON_LABEL;

export const toPeopleDirectoryEntry = (
  uid: string,
  data: Record<string, unknown>,
  includeGender = false
): PeopleDirectoryEntry => ({
  uid,
  displayName: resolveDirectoryDisplayName(data),
  ...(includeGender && (data.gender === 'masculino' || data.gender === 'femenino') ? { gender: data.gender } : {}),
  ...Object.fromEntries(
    PEOPLE_DIRECTORY_FIELDS.filter((field) => data[field] !== undefined).map((field) => [field, data[field]])
  ),
});

// Espejo de los permisos que habilitan cada selector en
// src/utils/permissions/permissions.ts: canManageMeetings, canManageAssignments,
// canManageCleaning, canEditHospitalityAssignments y canManagePreachingGroups.
const directoryPermissions = (requester: PeopleDirectoryRequester) => {
  const permissions = mergePermissions(
    requester.permissions,
    requester.derivedPermissions,
    getPermissionsFromServiceAssignments(requester)
  );
  const can = (department: string, action: string) => hasPermission({ permissions }, department, action);

  const meetingPlanner = ['reuniones', 'asignaciones'].some(
    (department) => can(department, 'create') && can(department, 'edit')
  );
  return { meetingPlanner, can, permissions };
};

export const canPlanMeetingParts = (requester: PeopleDirectoryRequester) =>
  directoryPermissions(requester).meetingPlanner;

export const canUsePeopleDirectory = (requester: PeopleDirectoryRequester): boolean => {
  const { meetingPlanner, can, permissions } = directoryPermissions(requester);
  return (
    meetingPlanner || (can('limpieza', 'create') && can('limpieza', 'edit')) ||
    can('acomodadores_microfonos', 'edit') ||
    can('predicacion', 'manage') ||
    permissions.predicacion?.territories?.manage === true
  );
};
