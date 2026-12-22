/**
 * Fechas no disponibles (viajes y ausencias). PURO: lo usan el planificador de la
 * app y Cloud Functions. Los dias son AAAA-MM-DD y ambos extremos se incluyen.
 */
export type UnavailablePeriod = { startDate: string; endDate: string };
export type UserUnavailablePeriod = UnavailablePeriod & { uid: string };

export const MAX_UNAVAILABLE_PERIODS = 20;

const isPeriod = (value: unknown): value is UnavailablePeriod => {
  const period = value as Partial<UnavailablePeriod> | null | undefined;
  return typeof period?.startDate === 'string' && typeof period.endDate === 'string'
    && period.startDate <= period.endDate;
};

export const readUnavailablePeriods = (value: unknown): UnavailablePeriod[] =>
  Array.isArray(value)
    ? value.filter(isPeriod).map(({ startDate, endDate }) => ({ startDate, endDate }))
    : [];

export const isUnavailableOn = (periods: readonly UnavailablePeriod[], dateKey: string): boolean =>
  periods.some(period => period.startDate <= dateKey && dateKey <= period.endDate);

export const unavailableUserIdsOn = (
  periods: readonly UserUnavailablePeriod[] | undefined, dateKey: string
): Set<string> =>
  new Set((periods ?? []).filter(period => isUnavailableOn([period], dateKey)).map(period => period.uid));

/** Agrega un periodo y une los que se traslapan, para que cada dia aparezca una sola vez. */
export const addUnavailablePeriod = (
  periods: readonly UnavailablePeriod[], added: UnavailablePeriod
): UnavailablePeriod[] => {
  const merged: UnavailablePeriod[] = [];
  for (const period of [...periods, added].sort((a, b) => a.startDate.localeCompare(b.startDate))) {
    const last = merged[merged.length - 1];
    if (last && period.startDate <= last.endDate) {
      if (period.endDate > last.endDate) last.endDate = period.endDate;
    } else {
      merged.push({ ...period });
    }
  }
  return merged;
};
