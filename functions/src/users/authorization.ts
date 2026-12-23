import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { isSystemPrincipalUser } from '../user-protection.js';
import { normalizeRole, parsePermissions } from './parsers.js';
import { canUsePeopleDirectory } from '../shared/people-directory.js';
import { hasPermission } from '../shared/permissions.js';
import {
  billingTimestampToMillis,
  isBillingExemptionActive,
  resolveBillingRestriction,
} from '../shared/billing-restriction.js';
import {
  SYSTEM_ACCESS_DOC_IDS,
  isCongregationAccessBlocked,
  isSystemAccessBlocked,
} from '../shared/congregation-access.js';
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

const readCongregationAccess = async (
  congregationId: string
): Promise<{ data: Record<string, unknown> | null; blocked: boolean }> => {
  const db = getFirestore();
  const [congregation, ...systemDocs] = await Promise.all([
    db.collection('congregations').doc(congregationId).get(),
    ...SYSTEM_ACCESS_DOC_IDS.map((id) => db.collection('system').doc(id).get()),
  ]);
  const data = congregation.exists ? (congregation.data() as Record<string, unknown>) : null;
  const blocked =
    (data !== null && isCongregationAccessBlocked(data)) ||
    systemDocs.some((snap) => snap.exists && isSystemAccessBlocked(snap.data() as Record<string, unknown>));
  return { data, blocked };
};

const readAccessibleCongregation = async (
  congregationId: string
): Promise<Record<string, unknown> | null> => {
  const { data, blocked } = await readCongregationAccess(congregationId);
  if (blocked) {
    throw new HttpsError(
      'failed-precondition',
      'El acceso de la congregacion esta en pausa, bloqueado o en mantenimiento.'
    );
  }
  return data;
};

/** Para tareas programadas: no avisar a congregaciones que no pueden abrir la app. */
export const isCongregationBlocked = async (congregationId: string): Promise<boolean> =>
  (await readCongregationAccess(congregationId)).blocked;

/** Admin SDK omite las reglas: toda lectura de datos de la congregacion debe pasar por aqui. */
export const assertCongregationAccess = async (congregationId: string): Promise<void> => {
  await readAccessibleCongregation(congregationId);
};

/** Escrituras administrativas: acceso vigente de la congregacion y cobro al corriente. */
export const assertAdministrativeBillingAccess = async (congregationId: string): Promise<void> => {
  const data = await readAccessibleCongregation(congregationId);
  if (data && resolveBillingRestriction(data).kind === 'restricted') {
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

const isActiveSuperAdmin = async (uid: string): Promise<boolean> => {
  const snap = await getFirestore().collection('superAdmins').doc(uid).get();
  return snap.exists && snap.data()?.isActive === true;
};

/**
 * Un administrador de congregacion no puede tomar ni desactivar las cuentas del
 * sistema principal ni las de la plataforma, aunque su perfil este en su congregacion.
 */
export const assertCanManageAccount = async (
  requester: RequesterProfile & { uid: string },
  target: Record<string, unknown> & { uid: string }
): Promise<void> => {
  if (requester.uid === target.uid) return;

  const targetIsSuperAdmin = await isActiveSuperAdmin(target.uid);
  if (!targetIsSuperAdmin && !isSystemPrincipalUser(target)) return;
  if (!targetIsSuperAdmin && isSystemPrincipalUser(requester)) return;
  if (await isActiveSuperAdmin(requester.uid)) return;

  throw new HttpsError('permission-denied', 'Esta cuenta esta protegida por el sistema principal.');
};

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
    Boolean(payload.monthlyLimits) ||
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
    Boolean(payload.monthlyLimits) ||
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
