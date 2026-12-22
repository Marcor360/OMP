import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { normalizeRole, parsePermissions } from './parsers.js';
import { canUsePeopleDirectory } from '../shared/people-directory.js';
import { hasPermission } from '../shared/permissions.js';
import {
  billingTimestampToMillis,
  isBillingExemptionActive,
  resolveBillingRestriction,
} from '../shared/billing-restriction.js';
import type {
  CreateUserPayload,
  PermissionAction,
  PermissionDepartment,
  RequesterProfile,
  UpdateUserPayload,
  UserPermissions,
} from './types.js';

export const hasCoordinatorOrSecretaryAssignment = (
  assignments: readonly { position?: string }[] | undefined
): boolean =>
  Array.isArray(assignments) &&
  assignments.some((assignment) => assignment?.position === 'coordinador' || assignment?.position === 'secretario');

export const isSystemRootUser = (flags: {
  isSystemUser?: boolean;
  isPrimaryAdmin?: boolean;
  isRootAdmin?: boolean;
  systemProtected?: boolean;
}): boolean =>
  flags.isSystemUser === true ||
  flags.isPrimaryAdmin === true ||
  flags.isRootAdmin === true ||
  flags.systemProtected === true;

export const stripOrgChartManageUnlessAuthorized = (
  permissions: UserPermissions | undefined,
  assignments: readonly { position?: string }[] | undefined,
  flags: { isSystemUser?: boolean; isPrimaryAdmin?: boolean; isRootAdmin?: boolean; systemProtected?: boolean }
): UserPermissions | undefined => {
  if (!permissions) return permissions;
  if (hasCoordinatorOrSecretaryAssignment(assignments) || isSystemRootUser(flags)) {
    return permissions;
  }

  for (const key of ['departments', 'organigrama'] as const) {
    const block = permissions[key];
    if (block?.manage === true) {
      delete block.manage;
      if (Object.keys(block).length === 0) {
        delete permissions[key];
      }
    }
  }

  return permissions;
};

export async function getRequesterProfile(uid: string): Promise<RequesterProfile> {
  const db = getFirestore();
  const snap = await db.collection('users').doc(uid).get();

  if (!snap.exists) {
    throw new HttpsError('permission-denied', 'No existe perfil del usuario autenticado.');
  }

  const data = snap.data();
  if (!data?.isActive) {
    throw new HttpsError('permission-denied', 'El usuario autenticado esta inactivo.');
  }

  const role = normalizeRole(data.role);
  if (!role) {
    throw new HttpsError('permission-denied', 'Rol de usuario invalido.');
  }

  return {
    ...(data as RequesterProfile),
    role,
    permissions: parsePermissions(data.permissions, { strict: false }),
    derivedPermissions: parsePermissions(data.derivedPermissions, { strict: false }),
  };
}

export { billingTimestampToMillis, isBillingExemptionActive };

export const assertAdministrativeBillingAccess = async (
  congregationId: string
): Promise<void> => {
  const snap = await getFirestore().collection('congregations').doc(congregationId).get();
  if (!snap.exists) return;

  const data = snap.data() as Record<string, unknown>;
  if (resolveBillingRestriction(data).kind === 'restricted') {
    throw new HttpsError(
      'failed-precondition',
      'La facturacion de la congregacion requiere atencion antes de realizar cambios administrativos.'
    );
  }
};

export const requesterHasPermission = (
  profile: Pick<RequesterProfile, 'role' | 'permissions' | 'derivedPermissions'>,
  department: PermissionDepartment,
  action: PermissionAction
): boolean =>
  profile.role === 'admin' || hasPermission(profile, department, action);

export function assertUserPermission(
  profile: RequesterProfile,
  action: PermissionAction
) {
  if (!requesterHasPermission(profile, 'usuarios', action)) {
    throw new HttpsError('permission-denied', 'No tienes permisos para gestionar usuarios.');
  }
}

export const requesterHasGlobalScreenAccess = (profile: RequesterProfile): boolean =>
  profile.role === 'admin' ||
  profile.servicePosition === 'coordinador' ||
  profile.servicePosition === 'secretario' ||
  profile.protectedFromDeletion === true ||
  profile.isSystemUser === true ||
  profile.isPrimaryAdmin === true ||
  profile.isRootAdmin === true ||
  profile.systemProtected === true;

// Perfil completo: correo, telefono, permisos, cargos y auditoria. El rol
// 'supervisor' por si solo no lo concede. Espejo de canViewUsers() (frontend) y
// canReadUsers() (rules_src/06-user-permissions.rules).
export const canViewFullUserProfiles = (profile: RequesterProfile): boolean =>
  requesterHasGlobalScreenAccess(profile) ||
  requesterHasPermission(profile, 'departments', 'manage') ||
  requesterHasPermission(profile, 'usuarios', 'view');

export function assertCanListUsers(profile: RequesterProfile) {
  if (!canViewFullUserProfiles(profile)) {
    throw new HttpsError('permission-denied', 'No tienes permisos para ver usuarios.');
  }
}

export function assertCanUsePeopleDirectory(profile: RequesterProfile) {
  if (!canViewFullUserProfiles(profile) && !canUsePeopleDirectory(profile)) {
    throw new HttpsError('permission-denied', 'No tienes permisos para ver usuarios.');
  }
}

export const assertDelegatedCreateIsSafe = (requester: RequesterProfile, payload: CreateUserPayload) => {
  if (requester.role === 'admin') return;

  if (
    payload.role !== 'user' ||
    Boolean(payload.participation) ||
    Boolean(payload.meetingParts) ||
    (payload.privileges && Object.keys(payload.privileges).length > 0) ||
    (payload.responsibilities && Object.keys(payload.responsibilities).length > 0) ||
    (payload.permissions && Object.keys(payload.permissions).length > 0) ||
    payload.serviceAssignments.length > 0
  ) {
    throw new HttpsError(
      'permission-denied',
      'Los permisos delegados no permiten asignar rol, privilegios ni funciones.'
    );
  }
};

export const assertDelegatedUpdateIsSafe = (
  requester: RequesterProfile,
  payload: UpdateUserPayload
) => {
  if (requester.role === 'admin') return;

  if (
    payload.role ||
    Boolean(payload.participation) ||
    Boolean(payload.meetingParts) ||
    payload.privilegesProvided ||
    payload.responsibilitiesProvided ||
    payload.permissionsProvided ||
    payload.serviceAssignmentsProvided ||
    payload.serviceAssignmentProvided
  ) {
    throw new HttpsError(
      'permission-denied',
      'Los permisos delegados no permiten cambiar rol, permisos, privilegios ni funciones.'
    );
  }
};
