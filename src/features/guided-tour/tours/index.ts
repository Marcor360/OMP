import type { Tour } from '@/src/features/guided-tour/model/tour.types';
import { GENERAL_TOURS } from '@/src/features/guided-tour/tours/general-tours';
import { MANAGEMENT_TOURS } from '@/src/features/guided-tour/tours/management-tours';

/** Catálogo completo. Para agregar un recorrido, ver docs/guided-tour.md. */
export const TOUR_REGISTRY: readonly Tour[] = [...GENERAL_TOURS, ...MANAGEMENT_TOURS];
