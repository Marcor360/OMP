import { renderBoxes } from '@/src/modules/printing/templates/boxes';
import { renderIcon } from '@/src/modules/printing/templates/icons';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { PrintContext } from '@/src/modules/printing/types/printing.types';
import { fitPage } from '@/src/modules/printing/utils/fit-page';
import { html } from '@/src/modules/printing/utils/safe-html';

export type PrintedGroup = {
  name: string;
  superintendent: string;
  assistant?: string;
  members: readonly string[];
};

const GROUPS_PER_ROW = 2;
const MEMBER_COLUMNS = 2;
/** Título, encargados y lugar de reunión de cada recuadro, en renglones. */
const FIXED_LINES = 7.5;

const STYLES = html`
  .top { display: flex; align-items: center; justify-content: space-between; padding: 4pt 9pt; background: var(--accent); color: #fff; }
  .top h2 { font-size: 1.3em; }
  .top span { font-size: 0.85em; }
  .leaders { display: flex; background: var(--tint); }
  .leaders div { flex: 1; min-width: 0; padding: 4pt 9pt; }
  .leaders .label { display: block; }
  .members { column-count: 2; column-gap: 12pt; margin: 0; padding: 4pt 9pt; list-style: none; }
  .members li { break-inside: avoid; padding: var(--padding) 0; border-bottom: 0.4pt solid var(--line); }
  .place { display: flex; align-items: center; gap: 4pt; padding: 2pt 9pt 7pt; color: var(--accent); }
  .place::after { content: ''; flex: 1; align-self: flex-end; border-bottom: 0.6pt solid var(--accent); }
`;

export const renderPreachingGroups = (groups: readonly PrintedGroup[], context: PrintContext): string => {
  const { t } = context;
  const boxes = groups.map(({ name, superintendent, assistant, members }) => html`
    <div class="top"><h2>${name}</h2><span>${t('printing.members', { count: members.length })}</span></div>
    <div class="leaders">
      <div><span class="label">${t('printing.superintendent')}</span><b>${superintendent}</b></div>
      ${assistant && html`<div><span class="label">${t('printing.assistant')}</span><b>${assistant}</b></div>`}
    </div>
    ${members.length > 0 && html`<ul class="members">${members.map((member) => html`<li>${member}</li>`)}</ul>`}
    <p class="place">${renderIcon('pin')} ${t('printing.meetingPlace')}</p>`);

  const rowMembers = Array.from({ length: Math.ceil(groups.length / GROUPS_PER_ROW) }, (_, row) =>
    Math.ceil(Math.max(...groups.slice(row * GROUPS_PER_ROW, (row + 1) * GROUPS_PER_ROW)
      .map(({ members }) => members.length)) / MEMBER_COLUMNS));
  const memberLines = rowMembers.reduce((sum, lines) => sum + lines, 0);

  return renderPage({
    list: 'preachingGroups',
    context,
    size: fitPage({
      rows: memberLines,
      countLines: () => memberLines + rowMembers.length * FIXED_LINES,
      min: 8,
      max: 11,
    }),
    styles: STYLES,
    body: renderBoxes(boxes, GROUPS_PER_ROW),
  });
};
