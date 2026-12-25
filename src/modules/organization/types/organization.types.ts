import type { Timestamp } from 'firebase/firestore';

export type OrganizationPosition =
  | 'coordinador'
  | 'secretario'
  | 'encargado'
  | 'auxiliar'
  | 'apoyo';

export type OrganizationDepartment =
  | 'coordinacion'
  | 'secretaria'
  | 'predicacion'
  | 'territorios'
  | 'reuniones'
  | 'asignaciones'
  | 'limpieza'
  | 'hospitalidad'
  | 'discursos'
  | 'tesoreria'
  | 'usuarios'
  | 'configuracion';

export interface Department {
  id: string;
  congregationId: string;
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  order: number;
  isActive: boolean;
  allowMultipleManagers: boolean;
  allowMultipleAssistants: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface DepartmentAssignment {
  id: string;
  congregationId: string;
  departmentId: string;
  departmentName: string;
  userId: string;
  displayName: string;
  position: OrganizationPosition;
  title: string;
  parentAssignmentId?: string | null;
  level: number;
  order: number;
  isActive: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
  createdBy?: string;
  updatedBy?: string;
}

export type OrganizationPerson = {
  id: string;
  userId: string;
  displayName: string;
  position: OrganizationPosition;
};

export type OrganizationArea = {
  id: string;
  name: string;
  description?: string;
  managers: OrganizationPerson[];
  helpers: OrganizationPerson[];
};

export type OrganizationWarning = 'missingCoordinator' | 'missingSecretary';

export type OrganizationOverview = {
  /** Coordinador, secretario y sus auxiliares, en orden de responsabilidad. */
  leaders: OrganizationPerson[];
  areas: OrganizationArea[];
  /** Áreas activas sin nadie a cargo ni auxiliares. */
  vacantAreas: OrganizationArea[];
  warnings: OrganizationWarning[];
};

export const DEFAULT_DEPARTMENTS: Pick<
  Department,
  'id' | 'name' | 'order' | 'allowMultipleManagers' | 'allowMultipleAssistants'
>[] = [
  {
    id: 'coordinacion',
    name: 'Coordinacion',
    order: 1,
    allowMultipleManagers: false,
    allowMultipleAssistants: false,
  },
  {
    id: 'secretaria',
    name: 'Secretaria',
    order: 2,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
  {
    id: 'predicacion',
    name: 'Predicacion',
    order: 3,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
  {
    id: 'reuniones',
    name: 'Reuniones',
    order: 4,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
  {
    id: 'asignaciones',
    name: 'Asignaciones',
    order: 6,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
  {
    id: 'limpieza',
    name: 'Limpieza',
    order: 7,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
  {
    id: 'hospitalidad',
    name: 'Hospitalidad',
    order: 8,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
  {
    id: 'discursos',
    name: 'Discursos',
    order: 9,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
  {
    id: 'tesoreria',
    name: 'Tesoreria',
    order: 10,
    allowMultipleManagers: false,
    allowMultipleAssistants: true,
  },
];
