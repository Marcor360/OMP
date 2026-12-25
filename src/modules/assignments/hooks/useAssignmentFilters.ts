import { useCallback, useMemo, useState } from 'react';

import {
  AssignmentCategory,
  AssignmentFilters,
  AssignmentTab,
} from '@/src/modules/assignments/types/assignment.types';

import { getMonthKeys, shiftMonth } from '@/src/utils/dates/month-range';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const isDateFilterKey = (
  key: keyof AssignmentFilters
): key is 'exactDate' | 'rangeStart' | 'rangeEnd' =>
  key === 'exactDate' || key === 'rangeStart' || key === 'rangeEnd';

const parseDateKey = (value: string): Date | null => {
  const trimmed = value.trim();
  if (!DATE_KEY_PATTERN.test(trimmed)) return null;

  const [yearPart, monthPart, dayPart] = trimmed.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  return parsed;
};

const resolveCategoryFromDate = (value: string): AssignmentCategory | null => {
  const parsed = parseDateKey(value);
  if (!parsed) return null;

  const weekDay = parsed.getDay();
  return weekDay === 0 || weekDay === 6 ? 'weekend' : 'midweek';
};

const createDefaultFilters = (congregationId: string, month: Date): AssignmentFilters => ({
  exactDate: '',
  ...getMonthKeys(month),
  category: 'all',
  subType: 'all',
  assignedPerson: '',
  congregationId,
  status: 'all',
});

export const useAssignmentFilters = (congregationId: string) => {
  const [activeTab, setActiveTab] = useState<AssignmentTab>('all');
  const [month, setMonthState] = useState(() => shiftMonth(new Date(), 0));
  const [filters, setFilters] = useState<AssignmentFilters>(() =>
    createDefaultFilters(congregationId, month)
  );

  const setMonth = useCallback((next: Date) => {
    setMonthState(next);
    setFilters((current) => ({ ...current, exactDate: '', ...getMonthKeys(next) }));
  }, []);

  const updateFilter = useCallback(
    <K extends keyof AssignmentFilters>(key: K, value: AssignmentFilters[K]) => {
      const autoCategory =
        isDateFilterKey(key) && typeof value === 'string'
          ? resolveCategoryFromDate(value)
          : null;

      if (autoCategory) {
        setActiveTab(autoCategory);
      }

      setFilters((current) => ({
        ...current,
        [key]: value,
        ...(autoCategory
          ? {
              category: autoCategory,
              subType:
                autoCategory === 'midweek' || autoCategory === 'weekend'
                  ? current.subType
                  : 'all',
            }
          : null),
      }));
    },
    []
  );

  const setCategory = useCallback((category: AssignmentTab) => {
    setActiveTab(category);
    setFilters((current) => ({
      ...current,
      category,
      subType:
        category === 'midweek' || category === 'weekend'
          ? current.subType
          : 'all',
    }));
  }, []);

  const resetFilters = useCallback(() => {
    setActiveTab('all');
    const today = shiftMonth(new Date(), 0);
    setMonthState(today);
    setFilters(createDefaultFilters(congregationId, today));
  }, [congregationId]);

  const effectiveFilters = useMemo(
    () => ({
      ...filters,
      congregationId,
      category: activeTab,
      subType:
        activeTab === 'midweek' || activeTab === 'weekend'
          ? filters.subType
          : 'all',
    }),
    [activeTab, congregationId, filters]
  );

  return {
    activeTab,
    filters: effectiveFilters,
    month,
    setMonth,
    updateFilter,
    setCategory,
    resetFilters,
  };
};
