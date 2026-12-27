import { renderIcon, type PrintIcon } from '@/src/modules/printing/templates/icons';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { estimateLines, fitPage, type FittedSize } from '@/src/modules/printing/utils/fit-page';
import { formatMonth } from '@/src/modules/printing/utils/print-period';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';
import { capitalizeFirst } from '@/src/utils/capitalize-first';
import { getMonthIdFromDateKey, parseDateKey } from '@/src/utils/dates/date-key';

export type DatedColumn = {
  title: string;
  icon: PrintIcon;
  /** Ancho relativo a las demás columnas. */
  weight: number;
};
/** `lines` es el texto de la celda por renglones; sirve para calcular cuánto ocupa. */
export type DatedCell = { lines: readonly string[]; markup: SafeHtml };
export type DatedRow = { dateKey: string; isWeekend: boolean; cells: readonly DatedCell[] };

type DatedTable = {
  columns: readonly DatedColumn[];
  rows: readonly DatedRow[];
  events: readonly PrintEvent[];
};

const DATE_WIDTH = 0.17;
const MIN_ROW_LINES = 2;
const MONTH_LINES = 1.7;
const EVENT_LINES = 1.8;

const toDate = (dateKey: string): Date => parseDateKey(dateKey) ?? new Date(NaN);

const formatDay = (dateKey: string, locale: string): string =>
  toDate(dateKey).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

export const formatEventDays = ({ startKey, endKey }: PrintEvent, locale: string): string =>
  startKey === endKey ? formatDay(startKey, locale) : `${formatDay(startKey, locale)} – ${formatDay(endKey, locale)}`;

/** Día en grande, con el día de la semana y el mes al lado. */
export const renderDay = (dateKey: string, locale: string): SafeHtml => {
  const date = toDate(dateKey);
  const format = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString(locale, options);
  return html`<div class="day"><b>${date.getDate()}</b><span><strong>${capitalizeFirst(format({ weekday: 'long' }))}</strong>${format({ month: 'short' })}</span></div>`;
};

const getColumnWidths = (columns: readonly DatedColumn[]): number[] => {
  const total = columns.reduce((sum, { weight }) => sum + weight, 0);
  return columns.map(({ weight }) => ((1 - DATE_WIDTH) * weight) / total);
};

/** Letra y espacio con los que la tabla llena una hoja. */
export const fitDatedTable = ({ columns, rows, events }: DatedTable, { months }: DatedPrintContext, max: number): FittedSize => {
  const widths = getColumnWidths(columns);
  const countRowLines = ({ cells }: DatedRow, fontSize: number): number => Math.max(
    MIN_ROW_LINES,
    ...cells.map(({ lines }, column) =>
      lines.reduce((sum, line) => sum + estimateLines(line, widths[column], fontSize), 0))
  );

  return fitPage({
    rows: rows.length + events.length,
    countLines: (fontSize) => rows.reduce((sum, row) => sum + countRowLines(row, fontSize), 0)
      + events.length * EVENT_LINES + (months > 1 ? months * MONTH_LINES : 0),
    min: 8,
    max,
  });
};

/** Una fila por reunión, con las asambleas intercaladas y un título por mes si hay varios. */
export const renderDatedTable = ({ columns, rows, events }: DatedTable, context: DatedPrintContext): SafeHtml => {
  const { locale, months, t } = context;
  const widths = getColumnWidths(columns);
  const span = columns.length + 1;

  const entries = [
    ...rows.map((row) => ({
      dateKey: row.dateKey,
      markup: html`<tr class="${row.isWeekend ? 'weekend' : 'midweek'}"><td>${renderDay(row.dateKey, locale)}</td>${
        row.cells.map(({ lines, markup }) => html`<td>${lines.length > 0 ? markup : html`<span class="none">–</span>`}</td>`)}</tr>`,
    })),
    ...events.map((event) => ({
      dateKey: event.startKey,
      markup: html`<tr class="event"><td colspan="${span}"><div>${renderIcon('people')}<span>${formatEventDays(event, locale)}</span><span>${event.title}</span></div></td></tr>`,
    })),
  ].sort((left, right) => left.dateKey.localeCompare(right.dateKey));

  const startsMonth = (index: number): boolean =>
    index === 0 || getMonthIdFromDateKey(entries[index].dateKey) !== getMonthIdFromDateKey(entries[index - 1].dateKey);
  const renderWidth = (ratio: number) => html`<col style="width: ${(ratio * 100).toFixed(2)}%">`;

  return html`<table>
    <colgroup>${renderWidth(DATE_WIDTH)}${widths.map(renderWidth)}</colgroup>
    <thead><tr><th>${t('printing.date')}</th>${columns.map(({ title, icon }) => html`<th>${renderIcon(icon)} ${title}</th>`)}</tr></thead>
    <tbody>${entries.map(({ dateKey, markup }, index) => [
      months > 1 && startsMonth(index)
        && html`<tr class="month"><td colspan="${span}">${formatMonth(toDate(dateKey), locale)}</td></tr>`,
      markup,
    ])}</tbody>
  </table>`;
};
