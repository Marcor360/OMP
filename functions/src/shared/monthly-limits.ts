/**
 * Maximos mensuales propios de las salidas a discursar y de las partes de la reunion.
 * PURO: lo usan Cloud Functions y la app. Las listas de acomodadores usan aparte
 * `participation.monthlyLimit`. Sin valor guardado no hay tope.
 */
export const monthlyLimitKinds = ['outgoingTalks', 'meetingParts'] as const;
export type MonthlyLimitKind = typeof monthlyLimitKinds[number];
export type MonthlyLimits = Partial<Record<MonthlyLimitKind, number>>;

/** Se muestra como "Siempre". */
export const ALWAYS_MONTHLY_LIMIT = 31;

const isLimit = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= ALWAYS_MONTHLY_LIMIT;

/** undefined si el valor no es un mapa de maximos conocidos. */
export function readMonthlyLimits(value: unknown): MonthlyLimits | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(([, limit]) => limit !== undefined);
  return entries.every(([kind, limit]) => (monthlyLimitKinds as readonly string[]).includes(kind) && isLimit(limit))
    ? Object.fromEntries(entries) : undefined;
}

export function reachesMonthlyLimit(limits: MonthlyLimits | undefined, kind: MonthlyLimitKind, count: number): boolean {
  const limit = limits?.[kind] ?? ALWAYS_MONTHLY_LIMIT;
  return limit < ALWAYS_MONTHLY_LIMIT && count >= limit;
}
