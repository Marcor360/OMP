// Plan keys also identify existing subscriptions and Stripe price secrets.
export const PLAN_LIMITS = { omp_80: 100, omp_150: 170, omp_250: 270 } as const;

export function normalizePlanLimit(value: unknown, plan: keyof typeof PLAN_LIMITS): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return PLAN_LIMITS[plan];
  const limit = Math.floor(value);
  if (limit === 70 || limit === 80) return PLAN_LIMITS.omp_80;
  if (limit === 120 || limit === 150) return PLAN_LIMITS.omp_150;
  if (limit === 200 || limit === 250) return PLAN_LIMITS.omp_250;
  return Math.max(PLAN_LIMITS.omp_80, limit);
}
