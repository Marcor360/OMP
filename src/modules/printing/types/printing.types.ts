import type { I18nContextType } from '@/src/i18n/index';
import type { PrintMonthCount } from '@/src/modules/printing/utils/print-period';

export type PrintListKey = 'attendants' | 'midweek' | 'cleaning' | 'preachingGroups' | 'orgChart';

/** Lo que toda hoja necesita además de sus datos. */
export type PrintContext = {
  congregationName: string;
  language: string;
  locale: string;
  t: I18nContextType['t'];
};

/** Hoja de una lista con fechas: el tamaño de letra baja al sumar meses. */
export type DatedPrintContext = PrintContext & {
  months: PrintMonthCount;
  periodLabel: string;
  /** Hora de inicio de la reunión, en minutos desde medianoche; con ella cada parte muestra la suya. */
  startMinutes?: number;
};

/** Asamblea que ocupa su propia fila entre las reuniones. Fechas YYYY-MM-DD. */
export type PrintEvent = { title: string; startKey: string; endKey: string };
