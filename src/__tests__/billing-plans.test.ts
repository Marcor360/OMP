import { normalizePlanLimit } from '@/functions/src/shared/plan-limits';
import {
  BILLING_PLAN_LABELS,
  BILLING_PLAN_LIMITS,
  BILLING_PLANS,
} from '@/src/types/billing';

describe('billing plans', () => {
  it('keeps active-user limits aligned with public plan keys', () => {
    expect(BILLING_PLANS).toEqual(['omp_80', 'omp_150', 'omp_250']);
    expect(BILLING_PLAN_LIMITS).toEqual({
      omp_80: 100,
      omp_150: 170,
      omp_250: 270,
    });
  });

  it('uses labels that match the plan capacity', () => {
    expect(BILLING_PLAN_LABELS).toEqual({
      omp_80: 'OMP 100',
      omp_150: 'OMP 170',
      omp_250: 'OMP 270',
    });
  });
});

describe('cupos de planes guardados en Firestore', () => {
  it.each([
    [70, 100], [80, 100], [100, 100],
    [120, 170], [150, 170], [170, 170],
    [200, 270], [250, 270], [270, 270],
    [95, 100], [300, 300],
  ])('interpreta el cupo %i como %i', (stored, expected) => {
    expect(normalizePlanLimit(stored, 'omp_80')).toBe(expected);
  });

  it('usa el cupo del plan cuando falta el límite almacenado', () => {
    expect(normalizePlanLimit(undefined, 'omp_150')).toBe(170);
  });
});
