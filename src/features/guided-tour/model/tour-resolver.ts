import type { Tour, TourAccess } from '@/src/features/guided-tour/model/tour.types';

/**
 * Recorridos y pasos que la persona puede ver ahora mismo. Los permisos
 * efectivos mandan: el rol solo cuenta a través de los helpers de permisos.
 */
export function resolveAvailableTours(
  registry: readonly Tour[],
  access: TourAccess | null
): Tour[] {
  if (!access?.user.isActive) return [];

  return registry
    .filter((tour) => (tour.platforms?.includes(access.platform) ?? true) && tour.isAvailable(access))
    .map((tour) => ({
      ...tour,
      steps: tour.steps.filter((step) => step.isAvailable?.(access) ?? true),
    }))
    .filter((tour) => tour.steps.length > 0);
}
