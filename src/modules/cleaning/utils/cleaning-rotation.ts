import type { CleaningGroup } from '@/src/modules/cleaning/types/cleaning-group.types';
import type {
  CleaningSchedule,
  CleaningScheduleItem,
  CleaningScheduleMeetingType,
} from '@/src/types/cleaning-schedule';

export type CleaningPlanningRow = {
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  meetingType: CleaningScheduleMeetingType;
  cleaningGroupId?: string;
  reservedForCleaning?: boolean;
};

/** `fill` respeta lo ya elegido; `replace` rehace las reuniones que aún no pasan. */
export type CleaningRotationMode = 'fill' | 'replace';

type RotationGroup = Pick<CleaningGroup, 'id' | 'name'>;
type MeetingSlot = Pick<CleaningPlanningRow, 'meetingDate' | 'meetingType'>;
type PreviousTurn = MeetingSlot & Pick<CleaningScheduleItem, 'cleaningGroupId' | 'status'>;

// El programa guarda un solo grupo por fecha y tipo de reunión.
const slotKey = ({ meetingDate, meetingType }: MeetingSlot): string => `${meetingDate}-${meetingType}`;

const compareSlots = (left: MeetingSlot, right: MeetingSlot): number =>
  slotKey(left).localeCompare(slotKey(right));

const sortGroupsForRotation = <T extends RotationGroup>(groups: T[]): T[] =>
  [...groups].sort(
    (left, right) =>
      left.name.localeCompare(right.name, 'es', { numeric: true, sensitivity: 'base' }) ||
      left.id.localeCompare(right.id)
  );

export const isCleaningRowVacant = (
  row: CleaningPlanningRow,
  knownGroupIds: ReadonlySet<string>
): boolean =>
  !row.reservedForCleaning && (!row.cleaningGroupId || !knownGroupIds.has(row.cleaningGroupId));

export const findPreviousCleaningSchedule = <
  T extends Pick<CleaningSchedule, 'id' | 'status' | 'startDate' | 'endDate'>,
>(
  schedules: T[],
  startDate: string,
  excludeScheduleId?: string
): T | undefined =>
  schedules
    .filter(
      (schedule) =>
        schedule.status === 'published' &&
        schedule.id !== excludeScheduleId &&
        schedule.startDate < startDate
    )
    .sort((left, right) => right.endDate.localeCompare(left.endDate))[0];

/**
 * Asigna cada reunión al grupo que lleva más tiempo sin limpiar. Sin elecciones
 * manuales equivale a una rueda en el orden de los nombres.
 */
export const buildCleaningRotation = (params: {
  rows: CleaningPlanningRow[];
  groups: RotationGroup[];
  knownGroupIds: ReadonlySet<string>;
  previousItems: PreviousTurn[];
  mode: CleaningRotationMode;
  today: string;
}): CleaningPlanningRow[] => {
  const { rows, knownGroupIds, mode, today } = params;
  const groups = sortGroupsForRotation(params.groups);
  if (groups.length === 0) return rows;

  const isOpen = (row: CleaningPlanningRow): boolean =>
    isCleaningRowVacant(row, knownGroupIds) ||
    (mode === 'replace' && !row.reservedForCleaning && row.meetingDate >= today);

  const slots = [
    ...new Map(
      rows.filter((row) => !row.reservedForCleaning).sort(compareSlots).map((row) => [slotKey(row), row])
    ).keys(),
  ];
  const groupBySlot = new Map<string, string>();
  for (const row of rows) {
    if (row.cleaningGroupId && !row.reservedForCleaning && !isOpen(row)) {
      groupBySlot.set(slotKey(row), row.cleaningGroupId);
    }
  }

  const firstDate = rows.reduce(
    (first, row) => (row.meetingDate < first ? row.meetingDate : first),
    rows[0]?.meetingDate ?? ''
  );
  const lastTurn = new Map<string, number>();
  let turn = 0;
  const registerTurn = (groupId: string): void => {
    turn += 1;
    lastTurn.set(groupId, turn);
  };

  params.previousItems
    .filter((item) => item.status !== 'cancelled' && item.meetingDate < firstDate)
    .sort(compareSlots)
    .forEach((item) => registerTurn(item.cleaningGroupId));

  slots.forEach((slot, index) => {
    const nextGroupId = groupBySlot.get(slots[index + 1]);
    const candidates = groups.length > 1 ? groups.filter((group) => group.id !== nextGroupId) : groups;
    const groupId =
      groupBySlot.get(slot) ??
      candidates.reduce((oldest, group) =>
        (lastTurn.get(group.id) ?? 0) < (lastTurn.get(oldest.id) ?? 0) ? group : oldest
      ).id;
    groupBySlot.set(slot, groupId);
    registerTurn(groupId);
  });

  return rows.map((row) =>
    isOpen(row) ? { ...row, cleaningGroupId: groupBySlot.get(slotKey(row)) } : row
  );
};

export const countCleaningTurns = (
  rows: CleaningPlanningRow[],
  groups: RotationGroup[]
): { id: string; name: string; turns: number }[] =>
  sortGroupsForRotation(groups).map(({ id, name }) => ({
    id,
    name,
    turns: rows.filter((row) => row.cleaningGroupId === id).length,
  }));
