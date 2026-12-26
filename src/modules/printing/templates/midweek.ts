import { formatEventDays, renderDay } from '@/src/modules/printing/templates/dated-table';
import { renderIcon } from '@/src/modules/printing/templates/icons';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';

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

const LIVING_AS_CHRISTIANS = 'livingAsChristians';
/** Hasta dos meses van cinco semanas por hoja: un mes cabe en una. Con tres se aprovecha más. */
const ROOMY_SIZE = { fontSize: 9, padding: 2.5 };
const COMPACT_SIZE = { fontSize: 8, padding: 0.6 };

const STYLES = html`
  .week { margin-bottom: 7pt; border: 0.8pt solid var(--line); border-radius: 8pt; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
  .top { display: flex; align-items: center; gap: 12pt; padding: 2.5pt 8pt; background: var(--tint); }
  .top h2 { flex: 1; font-size: 1.3em; }
  .top .label { display: block; line-height: 1.1; }
  .top .post { line-height: 1.15; }
  .sections { display: flex; }
  .section { flex: 1 1 0; min-width: 0; padding: 3pt 7pt 4pt; }
  .section:nth-child(2) { flex-grow: 1.25; }
  .section + .section { border-inline-start: 0.6pt solid var(--line); }
  h3 { color: var(--accent); font-size: 0.8em; letter-spacing: 0.3pt; }
  .part { display: flex; gap: 4pt; padding-top: var(--padding); line-height: 1.16; }
  .part .number { width: 0.8em; flex: none; color: var(--accent); font-weight: 800; }
  .part .label { white-space: nowrap; }
  .who { font-weight: 700; }
  .banner {
    display: flex; align-items: center; justify-content: center; gap: 8pt; margin-bottom: 7pt; padding: 3pt;
    border: 1pt dashed var(--accent); border-radius: 6pt; color: var(--accent); font-weight: 700;
  }
`;

const renderPost = (label: string, name: string | undefined): SafeHtml =>
  html`<div class="post"><span class="label">${label}</span><b>${name}</b></div>`;

const renderWeek = (program: MidweekProgram, { locale, t }: DatedPrintContext): SafeHtml => {
  let number = 0;
  const renderSong = (song: string | undefined) =>
    song && html`<div class="part"><span class="number">♪</span><span>${t('printing.song')} ${song}</span></div>`;

  const renderPart = ({ title, role, minutes, people, isNumbered }: MidweekPart): SafeHtml => {
    const names = html`<span class="who">${people.join(' / ')}</span>`;
    if (!isNumbered) return html`<div class="part"><span class="number"></span><div><span class="label">${role ?? title}</span> ${names}</div></div>`;
    number += 1;
    return html`<div class="part"><span class="number">${number}</span>
      <div>${title}<br>${names}${minutes !== undefined && html` <span class="label">${t('printing.minutes', { count: minutes })}</span>`}</div></div>`;
  };

  return html`<section class="week">
    <div class="top">${renderDay(program.dateKey, locale)}<h2>${program.bibleReading}</h2>
      ${renderPost(t('printing.chairman'), program.chairman)}
      ${program.openingPrayer && renderPost(t('printing.openingPrayer'), program.openingPrayer)}
      ${program.closingPrayer && renderPost(t('printing.closingPrayer'), program.closingPrayer)}</div>
    <div class="sections">${program.sections.map(({ key, title, parts }, index) => html`<div class="section"><h3>${title}</h3>
      ${index === 0 && renderSong(program.openingSong)}
      ${key === LIVING_AS_CHRISTIANS && renderSong(program.middleSong)}
      ${parts.map(renderPart)}
      ${index === program.sections.length - 1 && renderSong(program.closingSong)}</div>`)}</div>
  </section>`;
};

const byDate = (left: { dateKey: string }, right: { dateKey: string }): number => left.dateKey.localeCompare(right.dateKey);

export const renderMidweek = (
  programs: readonly MidweekProgram[],
  events: readonly PrintEvent[],
  context: DatedPrintContext
): string => {
  const entries = [
    ...programs.map((program) => ({ dateKey: program.dateKey, markup: renderWeek(program, context) })),
    ...events.map((event) => ({
      dateKey: event.startKey,
      markup: html`<div class="banner">${renderIcon('people')}<span>${formatEventDays(event, context.locale)}</span><span>${event.title}</span></div>`,
    })),
  ].sort(byDate);

  return renderPage({
    list: 'midweek',
    context,
    size: context.months === 3 ? COMPACT_SIZE : ROOMY_SIZE,
    styles: STYLES,
    body: html`${entries.map(({ markup }) => markup)}`,
  });
};
