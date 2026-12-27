import type {
  Department,
  DepartmentAssignment,
  OrganizationArea,
  OrganizationOverview,
  OrganizationPerson,
  OrganizationPosition,
  OrganizationWarning,
} from '@/src/modules/organization/types/organization.types';
import { normalizePersonSearch } from '@/src/utils/search/person-search';

const LEADERSHIP_DEPARTMENTS: readonly string[] = ['coordinacion', 'secretaria'];

const POSITION_ORDER: Record<OrganizationPosition, number> = {
  coordinador: 0,
  secretario: 1,
  encargado: 2,
  auxiliar: 3,
  apoyo: 4,
};

const sortAssignments = (a: DepartmentAssignment, b: DepartmentAssignment): number =>
  POSITION_ORDER[a.position] - POSITION_ORDER[b.position] ||
  a.order - b.order ||
  a.displayName.localeCompare(b.displayName, 'es');

const toPerson = ({ id, userId, displayName, position }: DepartmentAssignment): OrganizationPerson =>
  ({ id, userId, displayName, position });

const isVacant = (area: OrganizationArea): boolean => area.managers.length + area.helpers.length === 0;

export const buildOrganizationOverview = (
  departments: readonly Department[],
  assignments: readonly DepartmentAssignment[]
): OrganizationOverview => {
  const active = assignments
    .filter((assignment) => assignment.isActive && assignment.position in POSITION_ORDER)
    .sort(sortAssignments);

  const leaders = active
    .filter(({ departmentId }) => LEADERSHIP_DEPARTMENTS.includes(departmentId))
    .map(toPerson);

  const allAreas = departments
    .filter(({ id, isActive }) => isActive && !LEADERSHIP_DEPARTMENTS.includes(id))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es'))
    .map(({ id, name, description }): OrganizationArea => {
      const people = active.filter(({ departmentId }) => departmentId === id).map(toPerson);
      return {
        id,
        name,
        description: description?.trim() || undefined,
        managers: people.filter(({ position }) => position === 'encargado'),
        helpers: people.filter(({ position }) => position === 'auxiliar' || position === 'apoyo'),
      };
    });

  const warnings: OrganizationWarning[] = [];
  if (!leaders.some(({ position }) => position === 'coordinador')) warnings.push('missingCoordinator');
  if (!leaders.some(({ position }) => position === 'secretario')) warnings.push('missingSecretary');

  return {
    leaders,
    areas: allAreas.filter((area) => !isVacant(area)),
    vacantAreas: allAreas.filter(isVacant),
    warnings,
  };
};

export const matchesOrganizationSearch = (text: string, search: string): boolean => {
  const query = normalizePersonSearch(search);
  return Boolean(query) && normalizePersonSearch(text).includes(query);
};

/** Un área se conserva completa si coincide su nombre o alguna de sus personas. */
export const filterOrganizationOverview = (
  overview: OrganizationOverview,
  search: string,
  getAreaName: (area: OrganizationArea) => string = ({ name }) => name
): OrganizationOverview => {
  if (!normalizePersonSearch(search)) return overview;

  const matchesPerson = ({ displayName }: OrganizationPerson) => matchesOrganizationSearch(displayName, search);
  const matchesArea = (area: OrganizationArea) =>
    matchesOrganizationSearch(getAreaName(area), search) || [...area.managers, ...area.helpers].some(matchesPerson);

  return {
    ...overview,
    leaders: overview.leaders.filter(matchesPerson),
    areas: overview.areas.filter(matchesArea),
    vacantAreas: overview.vacantAreas.filter(matchesArea),
  };
};

export type UserOrganizationRole = { id: string; position: OrganizationPosition; area?: OrganizationArea };

export const getUserOrganizationRoles = (
  { leaders, areas }: OrganizationOverview,
  userId: string | undefined
): UserOrganizationRole[] => {
  if (!userId) return [];
  const isUser = (person: OrganizationPerson) => person.userId === userId;
  return [
    ...leaders.filter(isUser).map(({ id, position }) => ({ id, position })),
    ...areas.flatMap((area) =>
      [...area.managers, ...area.helpers].filter(isUser).map(({ id, position }) => ({ id, position, area }))
    ),
  ];
};
