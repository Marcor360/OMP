import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { formatMonth, type PrintMonthCount } from '@/src/modules/printing/utils/print-period';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';
import { capitalizeFirst } from '@/src/utils/capitalize-first';
import { getMonthIdFromDateKey, parseDateKey } from '@/src/utils/dates/date-key';

/** Con tres meses, unas 27 reuniones de dos renglones caben en una hoja carta. */
export const TABLE_FONT_SIZE: Record<PrintMonthCount, string> = { 1: '10.5pt', 2: '9.5pt', 3: '8pt' };

export type DatedRow = { dateKey: string; isWeekend: boolean; cells: readonly SafeHtml[] };

type Entry = { dateKey: string; render: () => SafeHtml };

const toDate = (dateKey: string): Date => parseDateKey(dateKey) ?? new Date(NaN);

export const formatDay = (dateKey: string, locale: string): string =>
  toDate(dateKey).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

const formatWeekday = (dateKey: string, locale: string): string =>
  capitalizeFirst(toDate(dateKey).toLocaleDateString(locale, { weekday: 'long' }));

export const formatEventDays = ({ startKey, endKey }: PrintEvent, locale: string): string =>
  startKey === endKey ? formatDay(startKey, locale) : `${formatDay(startKey, locale)} – ${formatDay(endKey, locale)}`;

type DatedTableOptions = {
  headers: readonly string[];
  rows: readonly DatedRow[];
  events: readonly PrintEvent[];
  context: DatedPrintContext;
};

/** Una fila por reunión, con las asambleas intercaladas y un título por mes si hay varios. */
export const renderDatedTable = ({ headers, rows, events, context }: DatedTableOptions): SafeHtml => {
  const { locale, months, t } = context;
  const columns = headers.length + 1;

  const entries: Entry[] = [
    ...rows.map((row) => ({
      dateKey: row.dateKey,
      render: () => html`<tr class="${row.isWeekend ? 'weekend' : 'midweek'}">
        <td class="date"><b>${formatDay(row.dateKey, locale)}</b> <span class="muted">${formatWeekday(row.dateKey, locale)}</span></td>
        ${row.cells.map((cell) => html`<td>${cell}</td>`)}</tr>`,
    })),
    ...events.map((event) => ({
      dateKey: event.startKey,
      render: () => html`<tr class="event"><td class="date">${formatEventDays(event, locale)}</td>
        <td class="name" colspan="${headers.length}">${event.title}</td></tr>`,
    })),
  ].sort((left, right) => left.dateKey.localeCompare(right.dateKey));

  const startsMonth = (index: number): boolean =>
    index === 0 || getMonthIdFromDateKey(entries[index].dateKey) !== getMonthIdFromDateKey(entries[index - 1].dateKey);

  return html`<table>
    <thead><tr><th>${t('printing.date')}</th>${headers.map((header) => html`<th>${header}</th>`)}</tr></thead>
    <tbody>${entries.map((entry, index) => [
      months > 1 && startsMonth(index)
        && html`<tr class="month"><td colspan="${columns}">${formatMonth(toDate(entry.dateKey), locale)}</td></tr>`,
      entry.render(),
    ])}</tbody>
  </table>`;
};
