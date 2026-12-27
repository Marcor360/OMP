import type { PreachingGroup, Territory, TerritoryAssignmentTarget } from '@/src/types/territory';

/** Clave de los territorios de toda la congregación; los de un grupo usan el id del grupo. */
export const CONGREGATION_TARGET_KEY = 'congregation';

export const getTargetKey = (target: TerritoryAssignmentTarget): string | null =>
  target.scope === 'congregation' ? CONGREGATION_TARGET_KEY : target.groupId ?? null;

type MonthlyCatalog = { territories: Territory[]; groups: PreachingGroup[] };

/**
 * Cambia los territorios de un solo destino y conserva los demás. Descarta los
 * grupos y territorios archivados: ya no se muestran y bloquearían el guardado.
 */
export const replaceMonthlyTarget = (
  current: TerritoryAssignmentTarget[],
  targetKey: string,
  territoryIds: string[],
  catalog: MonthlyCatalog
): TerritoryAssignmentTarget[] => {
  const numbersById = new Map(
    catalog.territories
      .filter((territory) => territory.status === 'active')
      .map((territory) => [territory.id, territory.number])
  );
  const groupsById = new Map(
    catalog.groups.filter((group) => group.isActive).map((group) => [group.id, group])
  );
  const group = groupsById.get(targetKey) ?? null;
  const isAvailable = (key: string | null): key is string =>
    key === CONGREGATION_TARGET_KEY || (key !== null && groupsById.has(key));

  if (!isAvailable(targetKey)) {
    throw new Error('Selecciona un grupo activo para la asignacion.');
  }
  if (new Set(territoryIds).size !== territoryIds.length) {
    throw new Error('No repitas territorios dentro de una asignacion.');
  }
  if (territoryIds.some((id) => !numbersById.has(id))) {
    throw new Error('Solo puedes asignar territorios activos.');
  }

  const withTerritories = (target: TerritoryAssignmentTarget, ids: string[]): TerritoryAssignmentTarget => {
    const items = ids
      .map((id) => ({ id, number: numbersById.get(id) }))
      .filter((item): item is { id: string; number: number } => item.number !== undefined)
      .sort((left, right) => left.number - right.number);
    return {
      ...target,
      territoryIds: items.map((item) => item.id),
      territoryNumbers: items.map((item) => item.number),
    };
  };

  const others = current
    .filter((target) => isAvailable(getTargetKey(target)) && getTargetKey(target) !== targetKey)
    .map((target) => withTerritories(target, target.territoryIds));
  const usedIds = new Set(others.flatMap((target) => target.territoryIds));
  if (territoryIds.some((id) => usedIds.has(id))) {
    throw new Error('Un territorio no puede repetirse dentro del mismo mes.');
  }

  const previous = current.find((target) => getTargetKey(target) === targetKey);
  const edited = withTerritories(
    {
      id: group ? `group_${group.id}` : CONGREGATION_TARGET_KEY,
      scope: group ? 'group' : 'congregation',
      groupId: group?.id ?? null,
      groupName: group?.name ?? null,
      territoryIds: [],
      territoryNumbers: [],
      notes: previous?.notes ?? null,
    },
    territoryIds
  );

  return [...others, edited].filter((target) => target.territoryIds.length > 0);
};
