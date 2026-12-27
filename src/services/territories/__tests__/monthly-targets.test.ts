import { CONGREGATION_TARGET_KEY, replaceMonthlyTarget } from '@/src/services/territories/monthly-targets';
import type { PreachingGroup, Territory, TerritoryAssignmentTarget } from '@/src/types/territory';

const territory = (number: number, status: Territory['status'] = 'active') =>
  ({ id: `territory_${number}`, number, status }) as Territory;

const group = (number: number, isActive = true) =>
  ({ id: `group_${number}`, name: `Grupo ${number}`, number, isActive }) as PreachingGroup;

const target = (groupId: string | null, numbers: number[], notes: string | null = null): TerritoryAssignmentTarget => ({
  id: groupId ? `group_${groupId}` : 'congregation',
  scope: groupId ? 'group' : 'congregation',
  groupId,
  groupName: groupId ? `Grupo ${groupId.split('_')[1]}` : null,
  territoryIds: numbers.map((number) => `territory_${number}`),
  territoryNumbers: numbers,
  notes,
});

const catalog = {
  territories: [territory(1), territory(2), territory(3), territory(4), territory(9, 'inactive')],
  groups: [group(1), group(2), group(8, false)],
};

describe('replaceMonthlyTarget', () => {
  it('edits the congregation and keeps every group', () => {
    const current = [target(null, [1]), target('group_1', [2])];

    expect(replaceMonthlyTarget(current, CONGREGATION_TARGET_KEY, ['territory_4', 'territory_3'], catalog)).toEqual([
      target('group_1', [2]),
      target(null, [3, 4]),
    ]);
  });

  it('edits one group, keeps its notes and leaves the rest alone', () => {
    const current = [target(null, [1]), target('group_1', [2], 'Nota'), target('group_2', [3])];

    expect(replaceMonthlyTarget(current, 'group_1', ['territory_4'], catalog)).toEqual([
      target(null, [1]),
      target('group_2', [3]),
      target('group_1', [4], 'Nota'),
    ]);
  });

  it('removes the target when it has no territories left', () => {
    expect(replaceMonthlyTarget([target(null, [1]), target('group_1', [2])], 'group_1', [], catalog)).toEqual([
      target(null, [1]),
    ]);
  });

  it('is not blocked by territories and groups archived after they were assigned', () => {
    const current = [target(null, [1, 9]), target('group_8', [2])];

    expect(replaceMonthlyTarget(current, 'group_1', ['territory_2'], catalog)).toEqual([
      target(null, [1]),
      target('group_1', [2]),
    ]);
  });

  it.each([
    ['a territory someone else already assigned', 'group_1', ['territory_1'], 'Un territorio no puede repetirse dentro del mismo mes.'],
    ['an archived territory', 'group_1', ['territory_9'], 'Solo puedes asignar territorios activos.'],
    ['an archived group', 'group_8', ['territory_2'], 'Selecciona un grupo activo para la asignacion.'],
    ['a repeated territory', 'group_1', ['territory_2', 'territory_2'], 'No repitas territorios dentro de una asignacion.'],
  ])('rejects %s', (_case, key, ids, message) => {
    expect(() => replaceMonthlyTarget([target(null, [1])], key, ids, catalog)).toThrow(message);
  });
});
