import type { Department, DepartmentAssignment, OrganizationPosition } from '../../types/organization.types';
import { getAreaColumns, splitInRows } from '../organizationLayout';
import { buildOrganizationOverview, filterOrganizationOverview, getUserOrganizationRoles } from '../organizationOverview';

const department = (id: string, order: number, extra: Partial<Department> = {}): Department => ({
  id, order, name: id, congregationId: 'c1', isActive: true,
  allowMultipleManagers: false, allowMultipleAssistants: true, ...extra,
});

const assignment = (
  displayName: string, position: OrganizationPosition, departmentId: string, extra: Partial<DepartmentAssignment> = {}
): DepartmentAssignment => ({
  id: `${departmentId}_${position}_${displayName}`, congregationId: 'c1', departmentId, departmentName: departmentId,
  userId: displayName, displayName, position, title: '', level: 0, order: 0, isActive: true, ...extra,
});

const names = (people: { displayName: string }[]) => people.map(({ displayName }) => displayName);
const ids = (areas: { id: string }[]) => areas.map(({ id }) => id);

const departments = [
  department('limpieza', 7), department('secretaria', 2), department('coordinacion', 1),
  department('predicacion', 3), department('tesoreria', 10), department('cerrada', 4, { isActive: false }),
];
const assignments = [
  assignment('Zoe', 'auxiliar', 'limpieza'),
  assignment('Ana', 'auxiliar', 'limpieza'),
  assignment('José', 'encargado', 'limpieza'),
  assignment('Ana', 'encargado', 'predicacion'),
  assignment('Saúl', 'secretario', 'secretaria'),
  assignment('Eva', 'auxiliar', 'secretaria'),
  assignment('Carlos', 'coordinador', 'coordinacion'),
  assignment('Baja', 'encargado', 'tesoreria', { isActive: false }),
];
const overview = buildOrganizationOverview(departments, assignments);

describe('buildOrganizationOverview', () => {
  it('orders leaders, areas and people by responsibility', () => {
    expect(names(overview.leaders)).toEqual(['Carlos', 'Saúl', 'Eva']);
    expect(ids(overview.areas)).toEqual(['predicacion', 'limpieza']);
    expect(names(overview.areas[1].managers)).toEqual(['José']);
    expect(names(overview.areas[1].helpers)).toEqual(['Ana', 'Zoe']);
    expect(overview.warnings).toEqual([]);
  });

  it('separates areas nobody serves in and leaves out inactive ones', () => {
    expect(ids(overview.vacantAreas)).toEqual(['tesoreria']);
  });

  it('keeps the areas and reports each missing leader', () => {
    const withoutLeaders = buildOrganizationOverview(departments, [assignment('Ana', 'auxiliar', 'limpieza')]);
    expect(withoutLeaders.warnings).toEqual(['missingCoordinator', 'missingSecretary']);
    expect(ids(withoutLeaders.areas)).toEqual(['limpieza']);
    expect(withoutLeaders.areas[0].managers).toEqual([]);
  });

  it('ignores positions it does not know', () => {
    const unknown = assignment('Ana', 'jefe' as OrganizationPosition, 'limpieza');
    expect(buildOrganizationOverview(departments, [unknown]).areas).toEqual([]);
  });
});

describe('filterOrganizationOverview', () => {
  it('finds a person without accents and keeps their whole area', () => {
    const result = filterOrganizationOverview(overview, ' jose ');
    expect(ids(result.areas)).toEqual(['limpieza']);
    expect(names(result.areas[0].helpers)).toEqual(['Ana', 'Zoe']);
    expect(result.leaders).toEqual([]);
  });

  it('finds an area by the name shown on screen', () => {
    const result = filterOrganizationOverview(overview, 'treasury', ({ id }) => (id === 'tesoreria' ? 'Treasury' : id));
    expect(ids(result.vacantAreas)).toEqual(['tesoreria']);
    expect(result.areas).toEqual([]);
  });

  it('returns everything for an empty search', () => {
    expect(filterOrganizationOverview(overview, '  ')).toBe(overview);
  });
});

it('lists every role a person has', () => {
  expect(getUserOrganizationRoles(overview, 'Ana').map(({ position, area }) => [position, area?.id]))
    .toEqual([['encargado', 'predicacion'], ['auxiliar', 'limpieza']]);
  expect(getUserOrganizationRoles(overview, 'Carlos').map(({ position }) => position)).toEqual(['coordinador']);
  expect(getUserOrganizationRoles(overview, undefined)).toEqual([]);
});

describe('area grid', () => {
  it.each([[288, 1], [358, 1], [736, 2], [992, 3], [1248, 3], [1888, 5], [2528, 6], [3808, 6]])(
    'fits the columns for %i px', (width, columns) => expect(getAreaColumns(width, 12)).toBe(columns)
  );

  it('uses fewer columns with few areas or large system text', () => {
    expect(getAreaColumns(1888, 2)).toBe(2);
    expect(getAreaColumns(1888, 0)).toBe(1);
    expect(getAreaColumns(736, 12, 1.5)).toBe(1);
  });

  it('splits areas in rows', () => {
    expect(splitInRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
