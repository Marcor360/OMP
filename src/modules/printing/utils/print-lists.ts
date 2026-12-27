import type { PrintListKey } from '@/src/modules/printing/types/printing.types';
import type { AppUser } from '@/src/types/user';
import {
  canEditHospitalityAssignments,
  canManageCleaning,
  canManageMeetings,
  canManageOrgChart,
  canManagePreachingGroups,
  isAdmin,
} from '@/src/utils/permissions/permissions';

export type PrintListDefinition = {
  key: PrintListKey;
  /** Las listas sin fechas se imprimen por personas y no piden meses. */
  dated: boolean;
  canPrint: (user: AppUser | null) => boolean;
};

/** Editar el organigrama es de coordinador y secretario; imprimirlo, también de cualquier administrador. */
export const canPrintOrgChart = (user: AppUser | null): boolean => isAdmin(user) || canManageOrgChart(user);

const PRINT_LISTS: readonly PrintListDefinition[] = [
  { key: 'attendants', dated: true, canPrint: canEditHospitalityAssignments },
  { key: 'midweek', dated: true, canPrint: canManageMeetings },
  { key: 'cleaning', dated: true, canPrint: canManageCleaning },
  { key: 'preachingGroups', dated: false, canPrint: canManagePreachingGroups },
  { key: 'orgChart', dated: false, canPrint: canPrintOrgChart },
];

/** Cada persona imprime solo las listas de las áreas que administra. */
export const getPrintableLists = (user: AppUser | null): PrintListDefinition[] =>
  PRINT_LISTS.filter(({ canPrint }) => canPrint(user));
