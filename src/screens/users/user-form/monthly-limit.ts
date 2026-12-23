export const ALWAYS_MONTHLY_LIMIT = 31;

/** Del 1 al 8 y "Siempre"; un valor guardado fuera de esas opciones también se muestra. */
export const monthlyLimitOptions = (current: number): number[] =>
  [...new Set([1, 2, 3, 4, 5, 6, 7, 8, current, ALWAYS_MONTHLY_LIMIT])].sort((left, right) => left - right);
