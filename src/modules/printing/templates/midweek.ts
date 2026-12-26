import { formatEventDays, formatDay } from '@/src/modules/printing/templates/dated-table';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import type { PrintMonthCount } from '@/src/modules/printing/utils/print-period';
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

/** Seis semanas por hoja: un mes completo cabe siempre en una. */
const FONT_SIZE: Record<PrintMonthCount, string> = { 1: '9pt', 2: '8.5pt', 3: '8.5pt' };
const LIVING_AS_CHRISTIANS = 'livingAsChristians';

const renderLine = (label: string | SafeHtml, who: string | SafeHtml = ''): SafeHtml =>
  html`<div class="part"><span>${label}</span><span class="who">${who}</span></div>`;

const renderWeek = (program: MidweekProgram, { locale, t }: DatedPrintContext): SafeHtml => {
  let number = 0;
  const renderSong = (song: string | undefined) => song && renderLine(`${t('printing.song')} ${song}`);

  const renderPart = ({ title, role, minutes, people, isNumbered }: MidweekPart): SafeHtml => {
    const names = people.join(' / ');
    if (!isNumbered) return renderLine(html`<span class="muted">${role ?? title}</span>`, names);
    number += 1;
    return renderLine(
      html`${number}. ${title}${minutes !== undefined && html` <span class="muted minutes">(${t('printing.minutes', { count: minutes })})</span>`}`,
      names
    );
  };

  return html`<section class="week">
    <h2>${formatDay(program.dateKey, locale)}${program.bibleReading && ` | ${program.bibleReading}`}</h2>
    ${renderLine(t('printing.chairman'), program.chairman)}
    ${renderSong(program.openingSong)}
    ${program.openingPrayer && renderLine(t('printing.openingPrayer'), program.openingPrayer)}
    ${program.sections.map(({ key, title, parts }) => html`<h3>${title}</h3>
      ${key === LIVING_AS_CHRISTIANS && renderSong(program.middleSong)}
      ${parts.map(renderPart)}`)}
    ${renderSong(program.closingSong)}
    ${program.closingPrayer && renderLine(t('printing.closingPrayer'), program.closingPrayer)}
  </section>`;
};

export const renderMidweek = (
  programs: readonly MidweekProgram[],
  events: readonly PrintEvent[],
  context: DatedPrintContext
): string => {
  const weeks = [
    ...programs.map((program) => ({ dateKey: program.dateKey, markup: renderWeek(program, context) })),
    ...events.map((event) => ({
      dateKey: event.startKey,
      markup: html`<section class="week"><h2>${formatEventDays(event, context.locale)} | ${event.title}</h2></section>`,
    })),
  ].sort((left, right) => left.dateKey.localeCompare(right.dateKey));

  return renderPage({
    title: context.t('printing.lists.midweek.title'),
    context,
    fontSize: FONT_SIZE[context.months],
    body: html`<div class="weeks">${weeks.map(({ markup }) => markup)}</div>`,
  });
};
