import { type Dispatch, type SetStateAction, useCallback, useMemo, useState } from 'react';

import { useI18n } from '@/src/i18n/index';
import type { CleaningGroup } from '@/src/modules/cleaning/types/cleaning-group.types';
import {
  buildCleaningRotation,
  countCleaningTurns,
  findPreviousCleaningSchedule,
  isCleaningRowVacant,
  type CleaningPlanningRow,
} from '@/src/modules/cleaning/utils/cleaning-rotation';
import { getCleaningScheduleItems } from '@/src/services/cleaning/cleaning-schedule-service';
import type { CleaningSchedule } from '@/src/types/cleaning-schedule';
import { formatDateKey } from '@/src/utils/dates/date-key';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

export const useCleaningRotation = (params: {
  congregationId: string | null | undefined;
  rows: CleaningPlanningRow[];
  onChangeRows: Dispatch<SetStateAction<CleaningPlanningRow[]>>;
  groups: CleaningGroup[];
  schedules: CleaningSchedule[];
  selectedScheduleId?: string;
  startDate: string;
}) => {
  const { congregationId, rows, onChangeRows, groups, schedules, selectedScheduleId, startDate } = params;
  const { t } = useI18n();
  const [rotating, setRotating] = useState(false);
  const [lastRotation, setLastRotation] = useState<{
    before: CleaningPlanningRow[];
    after: CleaningPlanningRow[];
  } | null>(null);

  const activeGroups = useMemo(() => groups.filter((group) => group.isActive), [groups]);
  const knownGroupIds = useMemo(() => new Set(groups.map((group) => group.id)), [groups]);
  const turns = useMemo(() => countCleaningTurns(rows, activeGroups), [activeGroups, rows]);
  const hasVacancies = useMemo(
    () => rows.some((row) => isCleaningRowVacant(row, knownGroupIds)),
    [knownGroupIds, rows]
  );
  // Cualquier edición o recarga crea otra lista, y entonces deshacer ya no aplica.
  const canUndo = lastRotation !== null && lastRotation.after === rows;

  const rotate = useCallback(async () => {
    if (!congregationId) return;

    if (!hasVacancies) {
      const confirmed = await confirmAlert({
        title: t('cleaning.rotation.redoTitle'),
        message: t('cleaning.rotation.redoMsg'),
        confirmLabel: t('cleaning.rotation.redo'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      });
      if (!confirmed) return;
    }

    setRotating(true);
    try {
      const previous = findPreviousCleaningSchedule(schedules, startDate, selectedScheduleId);
      const previousItems = previous
        ? await getCleaningScheduleItems({ congregationId, scheduleId: previous.id })
        : [];
      const after = buildCleaningRotation({
        rows,
        groups: activeGroups,
        knownGroupIds,
        previousItems,
        mode: hasVacancies ? 'fill' : 'replace',
        today: formatDateKey(new Date()),
      });
      setLastRotation({ before: rows, after });
      // Si mientras tanto se abrió otro programa, el resultado ya no le corresponde.
      onChangeRows((current) => (current === rows ? after : current));
    } catch (error) {
      showAlert(t('cleaning.rotation.failed'), formatFirestoreError(error));
    } finally {
      setRotating(false);
    }
  }, [
    activeGroups,
    congregationId,
    hasVacancies,
    knownGroupIds,
    onChangeRows,
    rows,
    schedules,
    selectedScheduleId,
    startDate,
    t,
  ]);

  const undo = useCallback(() => {
    if (canUndo && lastRotation) onChangeRows(lastRotation.before);
  }, [canUndo, lastRotation, onChangeRows]);

  return { rotating, turns, hasVacancies, canUndo, rotate, undo };
};
