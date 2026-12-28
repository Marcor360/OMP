import {
  AppUser,
  DepartmentPermissions,
  PermissionAction,
  PermissionDepartment,
  TerritoryPermissionAction,
  UserPermissions,
  UserRole,
  UserServiceAssignment,
  UserServiceDepartment,
} from '@/src/types/user';

export const ROLE_HIERARCHY: Record<UserRole, number> = {
  admin: 3,
  supervisor: 2,
  user: 1,
};

export const PERMISSION_DEPARTMENTS: PermissionDepartment[] = [
  'usuarios',
  'reuniones',
  'limpieza',
  'departments',
  'predicacion',
  'tesoreria',
  'pagos',
  'configuracion',
  'avisos',
  'asignaciones',
  'acomodadores_microfonos',
  'organigrama',
];

export const PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'manage',
  'approve',
  'export',
];

export const TERRITORY_PERMISSION_ACTIONS: TerritoryPermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'assign',
  'manage',
];

const FULL_DEPARTMENT_PERMISSIONS = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  manage: true,
  approve: true,
  export: true,
} satisfies Record<PermissionAction, boolean>;

export const SUPERVISOR_PERMISSION_TEMPLATE: Partial<Record<PermissionDepartment, PermissionAction[]>> = {
  usuarios: ['view', 'create', 'edit', 'delete'],
  reuniones: ['view', 'create', 'edit', 'delete', 'manage'],
  limpieza: ['view', 'create', 'edit', 'delete', 'manage'],
  // departments y organigrama removidos: el area de coordinacion no es un permiso delegable.
  predicacion: ['view', 'approve', 'export', 'manage'],
  tesoreria: ['view', 'create', 'edit', 'delete', 'manage'],
  pagos: ['view', 'create', 'approve', 'manage'],
  configuracion: ['view', 'edit', 'manage'],
  avisos: ['view', 'create', 'edit', 'delete', 'manage'],
  asignaciones: ['view', 'create', 'edit', 'delete', 'manage'],
  acomodadores_microfonos: ['view', 'create', 'edit', 'delete', 'manage'],
};

export const hasRole = (
  userRole: UserRole | undefined,
  requiredRole: UserRole
): boolean => {
  if (!userRole) return false;
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
};

export const isAdmin = (user: Pick<AppUser, 'role'> | null | undefined): boolean =>
  user?.role === 'admin';

export const isSupervisor = (user: Pick<AppUser, 'role'> | null | undefined): boolean =>
  user?.role === 'supervisor';

export const hasServiceAssignment = (
  user:
    | Pick<AppUser, 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined,
  position: UserServiceAssignment['position'],
  department?: UserServiceAssignment['department']
): boolean =>
  Boolean(
    (
      user?.servicePosition === position &&
      (department === undefined || user.serviceDepartment === department)
    ) ||
      user?.serviceAssignments?.some(
        (assignment) =>
          assignment.position === position &&
          (department === undefined || assignment.department === department)
      )
  );

export const hasGlobalScreenAccess = (
  user:
    | Pick<
        AppUser,
        | 'role'
        | 'servicePosition'
        | 'serviceDepartment'
        | 'serviceAssignments'
        | 'protectedFromDeletion'
        | 'isSystemUser'
        | 'isPrimaryAdmin'
        | 'isRootAdmin'
        | 'systemProtected'
      >
    | null
    | undefined
): boolean =>
  Boolean(
    user?.protectedFromDeletion === true ||
      user?.isSystemUser === true ||
      user?.isPrimaryAdmin === true ||
      user?.isRootAdmin === true ||
      user?.systemProtected === true ||
      hasServiceAssignment(user, 'coordinador') ||
      hasServiceAssignment(user, 'secretario')
  );

const fullPermissions = (): UserPermissions =>
  PERMISSION_DEPARTMENTS.reduce<UserPermissions>((permissions, department) => {
    if (department === 'pagos') return permissions;
    permissions[department] = { ...FULL_DEPARTMENT_PERMISSIONS };
    return permissions;
  }, {});

export const mergePermissions = (...permissionSets: (UserPermissions | null | undefined)[]): UserPermissions =>
  permissionSets.reduce<UserPermissions>((merged, permissions) => {
    if (!permissions) return merged;

    PERMISSION_DEPARTMENTS.forEach((department) => {
      const departmentPermissions = permissions[department];
      if (!departmentPermissions) return;

      const target = merged[department] ?? {};
      PERMISSION_ACTIONS.forEach((action) => {
        if (departmentPermissions[action] === true) {
          target[action] = true;
        }
      });
      if (department === 'predicacion' && departmentPermissions.territories) {
        const currentTerritories = target.territories ?? {};
        TERRITORY_PERMISSION_ACTIONS.forEach((action) => {
          if (departmentPermissions.territories?.[action] === true) {
            currentTerritories[action] = true;
          }
        });
        target.territories = currentTerritories;
      }
      merged[department] = target;
    });

    return merged;
  }, {});

export const getDefaultPermissionsByRole = (role: UserRole | undefined): UserPermissions => {
  if (role === 'admin') return fullPermissions();
  if (role === 'user') {
    return {
      reuniones: { view: true },
      avisos: { view: true },
      predicacion: { create: true },
    };
  }
  return {};
};

/**
 * Decision explicita para cada departamento de servicio.
 *
 * Un departamento de SERVICIO es una etiqueta organizacional; un departamento
 * de PERMISO es una capacidad del sistema. No son la misma lista y no deben serlo.
 *
 * null  -> mapeado en assignmentToPermissions()
 * string -> deliberadamente sin permisos derivados; el string es el motivo.
 *
 * Espejo en functions/src/shared/derived-permissions.ts. Copia fiel, sin
 * "mejoras" -- misma razon que assignmentToPermissions arriba.
 */
export const SERVICE_DEPARTMENT_PERMISSION_DECISIONS: Record<UserServiceDepartment, string | null> = {
  limpieza: null,
  tesoreria: null,
  predicacion: null,
  reuniones: null,
  discursos: null,
  acomodadores_microfonos: null,
  asignaciones: null,
  hospitalidad: null,
  territorios: null,
  literatura: 'Sin modulo en la app: un permiso hacia el no gatea nada.',
  mantenimiento: 'Sin modulo en la app: un permiso hacia el no gatea nada.',
  audio_video: 'Es un rol dentro de la lista de acomodadores, no un modulo propio.',
  usuarios: 'DELIBERADO por seguridad: ver nota abajo. Delegacion solo explicita.',
  configuracion: 'DELIBERADO por seguridad: misma razon que usuarios.',
  coordinacion:
    'Ya recibe acceso global via hasGlobalScreenAccess()/canManageDepartments(), que ' +
    'evaluan la posicion "coordinador" sin importar el departamento. Mapearlo aqui ' +
    'duplicaria un camino que ya esta cubierto.',
  secretaria:
    'Ya recibe acceso global via hasGlobalScreenAccess()/canManageDepartments(), que ' +
    'evaluan la posicion "secretario" sin importar el departamento. Mapearlo aqui ' +
    'duplicaria un camino que ya esta cubierto.',
};

// NOTA DE SEGURIDAD sobre 'usuarios' y 'configuracion':
// hasPermission('usuarios', ...) gatea crear, editar y borrar usuarios, y
// MODIFICAR LOS PERMISOS DE OTROS (rules_src/06-user-permissions.rules:20-30).
// Derivarlo de un cargo convertiria "asignar encargado de usuarios" en una
// escalada de privilegios silenciosa: esa persona podria otorgarse cualquier
// permiso a si misma. La delegacion aqui es explicita a proposito.

// Espejo (Fase 0) en functions/src/shared/derived-permissions.ts. Esta tabla
// solo existia aqui, en el frontend, por eso rules y functions nunca veian lo
// que un auxiliar/encargado deberia poder hacer. Si esta tabla cambia, cambiar
// tambien alla en el mismo PR -- la divergencia entre ambas copias es
// exactamente el bug que Fase 0 cierra.
export const assignmentToPermissions = (assignment: Pick<UserServiceAssignment, 'position' | 'department'>): UserPermissions => {
  if (assignment.position === 'encargado' && assignment.department === 'limpieza') {
    return {
      limpieza: { view: true, create: true, edit: true, delete: true, manage: true },
    };
  }

  if (assignment.position === 'auxiliar' && assignment.department === 'limpieza') {
    return {
      limpieza: { view: true, edit: true },
    };
  }

  if (assignment.position === 'encargado' && assignment.department === 'tesoreria') {
    return {
      tesoreria: { view: true, create: true, edit: true, delete: true, manage: true },
      pagos: { view: true, create: true, approve: true, manage: true },
    };
  }

  if (assignment.position === 'auxiliar' && assignment.department === 'tesoreria') {
    return {
      tesoreria: { view: true, create: true, edit: true },
      pagos: { view: true },
    };
  }

  if (
    assignment.position === 'encargado' &&
    (assignment.department === 'predicacion' || assignment.department === 'territorios')
  ) {
    return {
      predicacion: { view: true, approve: true, export: true, manage: true },
    };
  }

  if (
    assignment.position === 'auxiliar' &&
    (assignment.department === 'predicacion' || assignment.department === 'territorios')
  ) {
    return {
      predicacion: { view: true, export: true },
    };
  }

  if (assignment.position === 'encargado' && assignment.department === 'reuniones') {
    return {
      reuniones: { view: true, create: true, edit: true, delete: true, manage: true },
    };
  }

  if (assignment.position === 'auxiliar' && assignment.department === 'reuniones') {
    return {
      reuniones: { view: true, edit: true },
    };
  }

  if (assignment.position === 'encargado' && assignment.department === 'discursos') {
    return {
      asignaciones: { view: true, create: true, edit: true, delete: true, manage: true },
    };
  }

  if (assignment.position === 'auxiliar' && assignment.department === 'discursos') {
    return {
      asignaciones: { view: true, edit: true },
    };
  }

  if (assignment.position === 'encargado' && assignment.department === 'asignaciones') {
    return {
      asignaciones: { view: true, create: true, edit: true, delete: true, manage: true },
    };
  }

  if (assignment.position === 'auxiliar' && assignment.department === 'asignaciones') {
    return {
      asignaciones: { view: true, edit: true },
    };
  }

  if (
    assignment.position === 'encargado' &&
    (assignment.department === 'acomodadores_microfonos' || assignment.department === 'hospitalidad')
  ) {
    return {
      acomodadores_microfonos: { view: true, create: true, edit: true, manage: true },
      asignaciones: { view: true, create: true, edit: true, manage: true },
      reuniones: { view: true, edit: true },
    };
  }

  if (
    assignment.position === 'auxiliar' &&
    (assignment.department === 'acomodadores_microfonos' || assignment.department === 'hospitalidad')
  ) {
    return {
      acomodadores_microfonos: { view: true, edit: true },
      asignaciones: { view: true, edit: true },
      reuniones: { view: true, edit: true },
    };
  }

  const permissions: UserPermissions = {};

  if (__DEV__ && Object.keys(permissions).length === 0 && assignment.department) {
    const decision = SERVICE_DEPARTMENT_PERMISSION_DECISIONS[assignment.department];
    if (decision === null) {
      console.warn(
        `[permissions] '${assignment.department}' esta marcado como mapeado pero devolvio {}. ` +
        `Revisa assignmentToPermissions().`
      );
    }
  }

  return permissions;
};

export const getPermissionsFromServiceAssignments = (
  user:
    | Pick<AppUser, 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined
): UserPermissions => {
  const assignments: Pick<UserServiceAssignment, 'position' | 'department'>[] = [
    ...(user?.servicePosition
      ? [{ position: user.servicePosition, department: user.serviceDepartment }]
      : []),
    ...(user?.serviceAssignments ?? []),
  ];

  return mergePermissions(...assignments.map(assignmentToPermissions));
};

// Claves historicas equivalentes del organigrama. Se espejan para que cualquier
// lector (frontend o reglas) vea el mismo valor efectivo sin importar bajo cual
// clave se guardo el permiso. Evita fallos silenciosos por divergencia de taxonomia.
const ORG_CHART_PERMISSION_ALIASES: PermissionDepartment[] = ['departments', 'organigrama'];

const mirrorOrgChartPermissions = (permissions: UserPermissions): UserPermissions => {
  const union: DepartmentPermissions = {};
  let hasAny = false;

  ORG_CHART_PERMISSION_ALIASES.forEach((key) => {
    const dept = permissions[key];
    if (!dept) return;
    PERMISSION_ACTIONS.forEach((action) => {
      if (dept[action] === true) {
        union[action] = true;
        hasAny = true;
      }
    });
  });

  if (!hasAny) return permissions;

  ORG_CHART_PERMISSION_ALIASES.forEach((key) => {
    permissions[key] = { ...(permissions[key] ?? {}), ...union };
  });

  return permissions;
};

export const getEffectivePermissions = (
  user:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined
): UserPermissions =>
  mirrorOrgChartPermissions(
    mergePermissions(
      getDefaultPermissionsByRole(user?.role),
      user?.permissions,
      getPermissionsFromServiceAssignments(user)
    )
  );

export const hasPermission = (
  user:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined,
  department: PermissionDepartment,
  action: PermissionAction
): boolean => {
  if (!user) return false;
  if (user.role === 'admin' && department !== 'pagos') return true;

  return getEffectivePermissions(user)[department]?.[action] === true;
};

export const canManageUsers = (user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined): boolean =>
  isAdmin(user) ||
  hasPermission(user, 'usuarios', 'manage') ||
  (
    hasPermission(user, 'usuarios', 'view') &&
    hasPermission(user, 'usuarios', 'create') &&
    hasPermission(user, 'usuarios', 'edit')
  );

export const canManageMeetings = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean =>
  isAdmin(user) ||
  hasPermission(user, 'reuniones', 'manage') ||
  (
    hasPermission(user, 'reuniones', 'create') &&
    hasPermission(user, 'reuniones', 'edit')
  );

export const canManageAssignments = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean =>
  isAdmin(user) ||
  hasPermission(user, 'asignaciones', 'manage') ||
  (
    hasPermission(user, 'asignaciones', 'create') &&
    hasPermission(user, 'asignaciones', 'edit')
  );

/** Partes del programa de una reunión: las asigna también el encargado de reuniones. */
export const canAssignMeetingParts = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean =>
  canManageAssignments(user) || hasServiceAssignment(user, 'encargado', 'reuniones');

export const canManageEvents = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean =>
  isAdmin(user) ||
  hasPermission(user, 'avisos', 'manage') ||
  (
    hasPermission(user, 'avisos', 'create') &&
    hasPermission(user, 'avisos', 'edit')
  );

/**
 * Permiso propio, mas estrecho que canManageAssignments(). Espejo de
 * isOutgoingTalksManager() en rules_src/03-roles-and-managers.rules y de
 * assertOutgoingTalkManager() en functions/src/outgoing-talks.ts.
 */
export const canManageOutgoingTalks = (
  profile:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments' | 'isActive'>
    | null
    | undefined
): boolean => Boolean(
  profile?.isActive && (isAdmin(profile) || hasServiceAssignment(profile, 'encargado', 'discursos'))
);

export const canViewUsers = (
  user:
    | Pick<
        AppUser,
        | 'role'
        | 'permissions'
        | 'servicePosition'
        | 'serviceDepartment'
        | 'serviceAssignments'
        | 'protectedFromDeletion'
        | 'isSystemUser'
        | 'isPrimaryAdmin'
        | 'isRootAdmin'
        | 'systemProtected'
      >
    | null
    | undefined
): boolean =>
  isAdmin(user) ||
  hasGlobalScreenAccess(user) ||
  user?.permissions?.departments?.manage === true ||
  hasPermission(user, 'usuarios', 'view') ||
  hasPermission(user, 'usuarios', 'manage');

// Configuracion es de todos (tema, idioma, avisos, huella); esto solo decide
// quien ve ahi el plan y la administracion de la congregacion.
export const canViewCongregationSettings = (
  user:
    | Pick<
        AppUser,
        | 'role'
        | 'permissions'
        | 'servicePosition'
        | 'serviceDepartment'
        | 'serviceAssignments'
        | 'protectedFromDeletion'
        | 'isSystemUser'
        | 'isPrimaryAdmin'
        | 'isRootAdmin'
        | 'systemProtected'
      >
    | null
    | undefined
): boolean =>
  isAdmin(user) ||
  isSupervisor(user) ||
  hasGlobalScreenAccess(user) ||
  hasPermission(user, 'configuracion', 'view') ||
  hasPermission(user, 'configuracion', 'manage');

export const canViewCongregationModule = (
  user: Pick<AppUser, 'role' | 'isActive'> | null | undefined
): boolean => user?.isActive === true;

// Alias honesto: cualquier usuario activo puede ver su propia limpieza asignada.
// No usar para gatear pantallas de administración o gestión.
export const canViewOwnCleaning = canViewCongregationModule;

export const canViewOrgChart = (
  user: Pick<AppUser, 'isActive' | 'congregationId'> | null | undefined
): boolean =>
  Boolean(user?.isActive === true && typeof user.congregationId === 'string' && user.congregationId.trim().length > 0);

export const canManageDepartments = (
  user:
    | Pick<
        AppUser,
        | 'role'
        | 'isActive'
        | 'congregationId'
        | 'permissions'
        | 'servicePosition'
        | 'serviceDepartment'
        | 'serviceAssignments'
        | 'protectedFromDeletion'
        | 'isSystemUser'
        | 'isPrimaryAdmin'
        | 'isRootAdmin'
        | 'systemProtected'
      >
    | null
    | undefined
): boolean =>
  Boolean(
    user?.isActive === true &&
      typeof user.congregationId === 'string' &&
      user.congregationId.trim().length > 0 &&
      (
        hasGlobalScreenAccess(user) ||
        hasServiceAssignment(user, 'coordinador') ||
        hasServiceAssignment(user, 'secretario')
      )
  );

export const canManageOrgChart = canManageDepartments;

export const canManageCleaning = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean =>
  isAdmin(user) ||
  hasPermission(user, 'limpieza', 'manage') ||
  (
    hasPermission(user, 'limpieza', 'create') &&
    hasPermission(user, 'limpieza', 'edit')
  );

export const canManageHospitality = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean => canManageCleaning(user);

export const canManageHospitalityMicrophones = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean =>
  isAdmin(user) ||
  hasServiceAssignment(user, 'encargado', 'acomodadores_microfonos') ||
  hasPermission(user, 'acomodadores_microfonos', 'manage') ||
  (
    hasPermission(user, 'acomodadores_microfonos', 'create') &&
    hasPermission(user, 'acomodadores_microfonos', 'edit')
  );

/**
 * Editor del modulo: trabaja borradores (crear, llenar, cancelar
 * asignaciones, archivar el borrador). NO publica ni toca listas publicadas.
 * Espejo de isHospitalityMicrophonesEditor() en
 * rules_src/03-roles-and-managers.rules y de assertHospitalityEditor() en
 * functions/src/planning-schedules.ts. Si cambia el criterio, cambiar en los tres.
 */
export const canEditHospitalityAssignments = (
  user: Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'> | null | undefined
): boolean =>
  canManageHospitalityMicrophones(user) ||
  hasServiceAssignment(user, 'auxiliar', 'acomodadores_microfonos') ||
  hasPermission(user, 'acomodadores_microfonos', 'edit');

/**
 * Quien asigna personas puede ver y marcar ausencias ajenas; las propias, cualquiera.
 * Espejo de canManageUnavailability() en functions/src/unavailability.ts y de
 * isUnavailabilityManager() en rules_src/03-roles-and-managers.rules.
 */
export const canManageUnavailability = (user: Parameters<typeof canEditHospitalityAssignments>[0]): boolean =>
  canEditHospitalityAssignments(user) || canManageMeetings(user) || canManageAssignments(user);

/**
 * Quien planifica ve las reuniones sin publicar; los demás, solo las publicadas.
 * Espejo de canReadMeetingDrafts() en rules_src/03-roles-and-managers.rules.
 */
export const canReadMeetingDrafts = (
  user: (Parameters<typeof canManageUnavailability>[0] & Parameters<typeof hasGlobalScreenAccess>[0]) | null | undefined
): boolean =>
  canManageUnavailability(user) || canManageCleaning(user) || hasGlobalScreenAccess(user);

const hasPreachingAssignment = (
  user:
    | Pick<AppUser, 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined,
  position: 'encargado' | 'auxiliar'
): boolean =>
  Boolean(
    (
      user?.servicePosition === position &&
      (user.serviceDepartment === 'predicacion' || user.serviceDepartment === 'territorios')
    ) ||
      user?.serviceAssignments?.some(
        (assignment) =>
          assignment.position === position &&
          (assignment.department === 'predicacion' || assignment.department === 'territorios')
      )
  );

export const hasTerritoryPermission = (
  user:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined,
  action: TerritoryPermissionAction
): boolean => {
  if (!user) return false;
  if (action === 'view') return true;
  if (user.role === 'admin') return true;
  if (hasPreachingAssignment(user, 'encargado')) return true;

  const preachingPermissions = getEffectivePermissions(user).predicacion;
  if (preachingPermissions?.territories?.manage === true) return true;
  return preachingPermissions?.territories?.[action] === true;
};
export const canManageTerritoryCatalog = (
  user:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined
): boolean =>
  isAdmin(user) ||
  hasPreachingAssignment(user, 'encargado') ||
  hasTerritoryPermission(user, 'create') ||
  hasTerritoryPermission(user, 'edit') ||
  hasTerritoryPermission(user, 'delete');

export const canManagePreachingGroups = (
  user:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined
): boolean =>
  isAdmin(user) ||
  hasPreachingAssignment(user, 'encargado') ||
  getEffectivePermissions(user).predicacion?.territories?.manage === true;

export const canAssignMonthlyTerritories = (
  user:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined
): boolean =>
  isAdmin(user) ||
  hasPreachingAssignment(user, 'encargado') ||
  hasTerritoryPermission(user, 'assign');

export const canManageTerritories = (
  user:
    | Pick<AppUser, 'role' | 'permissions' | 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>
    | null
    | undefined
): boolean =>
  canManageTerritoryCatalog(user) ||
  canManagePreachingGroups(user) ||
  canAssignMonthlyTerritories(user) ||
  hasPermission(user, 'predicacion', 'manage');

export const getVisibleTabs = (
  user:
    | Pick<
        AppUser,
        | 'role'
        | 'isActive'
        | 'permissions'
        | 'servicePosition'
        | 'serviceDepartment'
        | 'serviceAssignments'
        | 'protectedFromDeletion'
        | 'isSystemUser'
        | 'isPrimaryAdmin'
        | 'isRootAdmin'
        | 'systemProtected'
      >
    | null
    | undefined,
  _isElder?: boolean
): ('index' | 'users' | 'meetings' | 'assignments' | 'profile' | 'settings' | 'cleaning' | 'preaching' | 'org-chart')[] => {
  const base = ['index', 'meetings', 'assignments', 'preaching', 'org-chart', 'profile', 'settings'] as const;
  const visible = new Set<typeof base[number] | 'users' | 'cleaning'>(base);

  if (canViewUsers(user)) visible.add('users');
  if (canViewOwnCleaning(user)) {
    visible.add('cleaning');
  }

  return Array.from(visible);
};
