/**
 * Perfiles sintéticos por rol y responsabilidad. Reproducen la forma que guardan
 * createUserByAdmin y updateUserByAdmin. `derivedPermissions` no se siembra: la
 * calcula la Cloud Function real, y seedMember espera a que exista.
 */
type Role = 'admin' | 'supervisor' | 'user';
type Assignment = { position: string; department?: string };
type Permissions = Record<string, Record<string, unknown>>;

export type MemberProfile = {
  role: Role;
  displayName: string;
  assignments?: Assignment[];
  permissions?: Permissions;
  privileges?: Record<string, boolean>;
  isActive?: boolean;
  extra?: Record<string, unknown>;
};

const DEPARTMENTS: Record<string, string> = {
  predicacion: 'Predicacion', limpieza: 'Limpieza', reuniones: 'Reuniones', discursos: 'Discursos',
  acomodadores_microfonos: 'Acomodadores y Microfonos', tesoreria: 'Tesoreria',
};
const POSITIONS: Record<string, string> = {
  encargado: 'Encargado de', auxiliar: 'Auxiliar de', coordinador: 'Coordinador', secretario: 'Secretario',
};
const labelOf = ({ position, department }: Assignment): string =>
  [POSITIONS[position], department && DEPARTMENTS[department]].filter(Boolean).join(' ');

const inCharge = (department: string): Assignment[] => [{ position: 'encargado', department }];
const assisting = (department: string): Assignment[] => [{ position: 'auxiliar', department }];
const ELDER = { isElder: true, isMinisterialServant: false };

export const PROFILES = {
  admin: { role: 'admin', displayName: 'Ada Administra' },
  coordinator: { role: 'admin', displayName: 'Carlos Coordina', assignments: [{ position: 'coordinador' }], privileges: ELDER },
  coordinatorSupervisor: { role: 'supervisor', displayName: 'Cora Coordina', assignments: [{ position: 'coordinador' }], privileges: ELDER },
  secretary: { role: 'admin', displayName: 'Saul Secretario', assignments: [{ position: 'secretario' }], privileges: ELDER },

  supervisor: { role: 'supervisor', displayName: 'Sergio Sinpermisos' },
  usersSupervisor: {
    role: 'supervisor', displayName: 'Ursula Usuarios',
    permissions: { usuarios: { view: true, create: true, edit: true, delete: true } },
  },
  usersViewer: { role: 'supervisor', displayName: 'Vera Consulta', permissions: { usuarios: { view: true } } },
  eventsSupervisor: { role: 'supervisor', displayName: 'Elias Eventos', permissions: { avisos: { view: true, create: true, edit: true, manage: true } } },

  preachingManager: { role: 'supervisor', displayName: 'Pedro Predica', assignments: inCharge('predicacion'), privileges: ELDER },
  preachingManagerNotElder: { role: 'supervisor', displayName: 'Noel Noanciano', assignments: inCharge('predicacion') },
  preachingAssistant: { role: 'supervisor', displayName: 'Paula Auxiliar', assignments: assisting('predicacion') },
  cleaningManager: { role: 'supervisor', displayName: 'Lucia Limpieza', assignments: inCharge('limpieza') },
  cleaningAssistant: { role: 'supervisor', displayName: 'Lalo Auxiliar', assignments: assisting('limpieza') },
  meetingsManager: { role: 'supervisor', displayName: 'Raul Reuniones', assignments: inCharge('reuniones') },
  meetingsAssistant: { role: 'supervisor', displayName: 'Rita Auxiliar', assignments: assisting('reuniones') },
  talksManager: { role: 'supervisor', displayName: 'Dario Discursos', assignments: inCharge('discursos') },
  talksAssistant: { role: 'supervisor', displayName: 'Dora Auxiliar', assignments: assisting('discursos') },
  hospitalityManager: { role: 'supervisor', displayName: 'Hugo Acomoda', assignments: inCharge('acomodadores_microfonos') },
  hospitalityAssistant: { role: 'supervisor', displayName: 'Hilda Auxiliar', assignments: assisting('acomodadores_microfonos') },
  treasurer: { role: 'supervisor', displayName: 'Teo Tesorero', assignments: inCharge('tesoreria') },
  treasuryAssistant: { role: 'supervisor', displayName: 'Tina Auxiliar', assignments: assisting('tesoreria') },

  user: { role: 'user', displayName: 'Uriel Usuario' },
  /** Rol user con un cargo: el cargo da permisos, el rol no cambia. */
  cleaningUser: { role: 'user', displayName: 'Clara Encargada', assignments: inCharge('limpieza') },
  elder: { role: 'user', displayName: 'Anselmo Anciano', privileges: ELDER, extra: { gender: 'masculino' } },
  servant: { role: 'user', displayName: 'Simon Siervo', privileges: { isElder: false, isMinisterialServant: true }, extra: { gender: 'masculino' } },
  pioneer: { role: 'user', displayName: 'Petra Precursora', privileges: { isRegularPioneer: true } },
  inactive: { role: 'user', displayName: 'Ines Inactiva', isActive: false },
} satisfies Record<string, MemberProfile>;

export type ProfileName = keyof typeof PROFILES;

export const buildUserDocument = (
  { role, displayName, assignments = [], permissions, privileges, isActive = true, extra }: MemberProfile,
  identity: { uid: string; email: string; congregationId: string },
): Record<string, unknown> => {
  const [firstName, lastName] = displayName.split(' ');
  const now = new Date();
  return {
    ...identity,
    emailKey: identity.email,
    displayName, firstName, lastName,
    role, isActive,
    status: isActive ? 'active' : 'inactive',
    phone: '5550000000',
    gender: 'femenino',
    serviceAssignments: assignments.map((assignment) => ({ ...assignment, label: labelOf(assignment) })),
    serviceAssignmentKeys: assignments.map(({ position, department }) => `${position}:${department ?? ''}`),
    ...(assignments[0] ? { servicePosition: assignments[0].position } : {}),
    ...(assignments[0]?.department ? { serviceDepartment: assignments[0].department } : {}),
    ...(permissions ? { permissions } : {}),
    ...(privileges ? { privileges } : {}),
    isElder: privileges?.isElder === true,
    isMinisterialServant: privileges?.isMinisterialServant === true,
    createdAt: now, updatedAt: now,
    ...extra,
  };
};
