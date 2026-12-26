import { formatEventDays } from '@/src/modules/printing/templates/dated-table';
import { renderIcon, type PrintIcon } from '@/src/modules/printing/templates/icons';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { estimateLines, fitPage, type FittedSize } from '@/src/modules/printing/utils/fit-page';
import { buildMidweekBlocks, type MidweekBlock, type MidweekRow } from '@/src/modules/printing/utils/midweek-rows';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';
import { capitalizeFirst } from '@/src/utils/capitalize-first';
import { parseDateKey } from '@/src/utils/dates/date-key';

export type MidweekPart = {
  title: string;
  /** Se muestra junto al nombre: conductor, lector. */
  role?: string;
  minutes?: number;
  people: readonly string[];
  /** El lector acompaña al estudio anterior y no lleva número propio. */
  isNumbered: boolean;
};

export type MidweekProgram = {
  dateKey: string;
  bibleReading: string;
  chairman?: string;
  openingSong?: string;
  openingPrayer?: string;
  middleSong?: string;
  closingSong?: string;
  closingPrayer?: string;
  sections: readonly { key: string; title: string; parts: readonly MidweekPart[] }[];
};

type Week = { program: MidweekProgram; blocks: readonly MidweekBlock[]; events: readonly PrintEvent[] };

/** Con dos semanas la letra se lee desde el tablero; con tres bajaría de 8 puntos. */
const WEEKS_PER_SHEET = 2;
const MIN_FONT = 8;
const MAX_FONT = 11.5;
const TITLE_WIDTH = 0.5;
const NAMES_WIDTH = 0.33;
/** Renglones que ocupan, con sus márgenes, la fecha, el título de cada sección y una asamblea. */
const WEEK_LINES = 2.8;
const SECTION_LINES = 1.6;
const EVENT_LINES = 2.4;

const SECTION_THEMES: Record<string, { icon: PrintIcon; accent: string; tint: string }> = {
  treasuresOfTheBible: { icon: 'book', accent: '#2f4b8f', tint: '#edf1fa' },
  applyYourselfToTheFieldMinistry: { icon: 'speech', accent: '#1c6b52', tint: '#e9f5f0' },
  livingAsChristians: { icon: 'people', accent: '#7a2e5c', tint: '#f9f0f5' },
};
const DEFAULT_THEME = SECTION_THEMES.livingAsChristians;

const STYLES = html`
  .sheet + .sheet { break-before: page; page-break-before: always; }
  .week { break-inside: avoid; page-break-inside: avoid; }
  .week + .week, .banner + .week, .week + .banner { margin-top: 1.1em; }
  h2 {
    display: flex; align-items: baseline; gap: 0.5em; padding-bottom: 0.15em; margin-bottom: 0.15em;
    border-bottom: 1.4pt solid var(--accent); color: var(--accent); font-size: 1.45em; line-height: 1.15;
  }
  h2 .reading { padding-inline-start: 0.5em; border-inline-start: 1.4pt solid var(--line); color: #1f2430; font-weight: 600; line-height: 1; }
  h3 {
    display: flex; align-items: center; gap: 0.5em; margin: 0.3em 0 0.1em; padding: 0.12em 0.6em; border-radius: 4pt;
    background: var(--section-tint); color: var(--section); font-size: 1.05em; text-transform: uppercase; letter-spacing: 0.3pt;
  }
  .row { display: flex; align-items: baseline; gap: 0.6em; padding: var(--padding) 0.6em; border-bottom: 0.5pt solid #e6e7ec; }
  .row > :empty::before { content: '\\200b'; }
  .time { width: 2.7em; flex: none; color: #5b6270; font-variant-numeric: tabular-nums; }
  .number { width: 1.1em; flex: none; color: var(--section); font-weight: 800; text-align: center; }
  .title { flex: 1; min-width: 0; }
  .title .label { white-space: nowrap; }
  .role { width: 5.6em; flex: none; color: #5b6270; font-size: 0.85em; text-align: end; }
  .names { width: 34%; flex: none; font-weight: 700; }
  .blank { display: inline-block; width: 85%; border-bottom: 0.7pt solid #8b919d; }
  .banner {
    display: flex; align-items: center; justify-content: center; gap: 8pt; padding: 0.4em;
    border: 1pt dashed var(--accent); border-radius: 6pt; color: var(--accent); font-weight: 700;
  }
`;

const formatNames = (people: readonly string[]): string => people.join(' & ');

const formatDate = (dateKey: string, locale: string): string => capitalizeFirst(
  (parseDateKey(dateKey) ?? new Date(NaN)).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })
);

const renderRow = (row: MidweekRow, showTimes: boolean, { t }: DatedPrintContext): SafeHtml => html`<div class="row">
  ${showTimes && html`<span class="time">${row.time}</span>`}<span class="number">${row.isSong ? renderIcon('music') : row.number}</span>
  <span class="title">${row.title}${row.minutes !== undefined && html` <span class="label">${t('printing.minutes', { count: row.minutes })}</span>`}</span>
  <span class="role">${row.people && row.role}</span>
  <span class="names">${row.people && (row.people.length > 0 ? formatNames(row.people) : html`<span class="blank">&nbsp;</span>`)}</span>
</div>`;

const renderBlock = ({ key, title, rows }: MidweekBlock, showTimes: boolean, context: DatedPrintContext): SafeHtml => {
  const { icon, accent, tint } = SECTION_THEMES[key] ?? DEFAULT_THEME;
  return html`<div style="--section:${accent};--section-tint:${tint}">${title && html`<h3>${renderIcon(icon)} ${title}</h3>`}
    ${rows.map((row) => renderRow(row, showTimes, context))}</div>`;
};

const renderEvent = (event: PrintEvent, locale: string): SafeHtml =>
  html`<div class="banner">${renderIcon('people')}<span>${formatEventDays(event, locale)}</span><span>${event.title}</span></div>`;

const renderWeek = ({ program, blocks, events }: Week, context: DatedPrintContext): SafeHtml => {
  const { locale, startMinutes } = context;
  return html`${events.map((event) => renderEvent(event, locale))}<section class="week">
    <h2><span>${formatDate(program.dateKey, locale)}</span>${program.bibleReading && html`<span class="reading">${program.bibleReading}</span>`}</h2>
    ${blocks.map((block) => renderBlock(block, startMinutes !== undefined, context))}
  </section>`;
};

const countRowLines = ({ title, people = [] }: MidweekRow, fontSize: number): number => Math.max(
  estimateLines(title, TITLE_WIDTH, fontSize), estimateLines(formatNames(people), NAMES_WIDTH, fontSize)
);

const countWeekLines = ({ blocks, events }: Week, fontSize: number): number =>
  WEEK_LINES + events.length * EVENT_LINES
  + blocks.reduce((sum, { title, rows }) => sum + (title ? SECTION_LINES : 0)
    + rows.reduce((lines, row) => lines + countRowLines(row, fontSize), 0), 0);

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** La misma letra en todas las hojas: la que necesita la hoja más llena. */
const fitSheets = (sheets: readonly (readonly Week[])[]): FittedSize => fitPage({
  rows: Math.max(...sheets.map((weeks) => sum(weeks.map(({ blocks }) => sum(blocks.map(({ rows }) => rows.length)))))),
  countLines: (fontSize) => Math.max(...sheets.map((weeks) => sum(weeks.map((week) => countWeekLines(week, fontSize))))),
  min: MIN_FONT,
  max: MAX_FONT,
});

export const renderMidweek = (
  programs: readonly MidweekProgram[],
  events: readonly PrintEvent[],
  context: DatedPrintContext
): string => {
  const sorted = [...programs].sort((left, right) => left.dateKey.localeCompare(right.dateKey));
  const weeks = sorted.map((program, index): Week => ({
    program,
    blocks: buildMidweekBlocks(program, context.startMinutes, context.t),
    events: events.filter(({ startKey }) => startKey <= program.dateKey && (index === 0 || startKey > sorted[index - 1].dateKey)),
  }));
  const lastKey = sorted[sorted.length - 1]?.dateKey ?? '';
  const sheets = Array.from({ length: Math.ceil(weeks.length / WEEKS_PER_SHEET) }, (_, index) =>
    weeks.slice(index * WEEKS_PER_SHEET, (index + 1) * WEEKS_PER_SHEET));

  return renderPage({
    list: 'midweek',
    context,
    size: fitSheets(sheets),
    styles: STYLES,
    body: html`${sheets.map((sheet) => html`<div class="sheet">${sheet.map((week) => renderWeek(week, context))}</div>`)}
      ${events.filter(({ startKey }) => startKey > lastKey).map((event) => renderEvent(event, context.locale))}`,
  });
};
