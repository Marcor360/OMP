import { renderBoxes } from '@/src/modules/printing/templates/boxes';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { PrintedGroup } from '@/src/modules/printing/templates/preaching-groups';
import type { PrintContext } from '@/src/modules/printing/types/printing.types';
import { fitPage } from '@/src/modules/printing/utils/fit-page';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';

export type OrgChartBox = { title: string; managers: readonly string[]; helpers: readonly string[] };

export type PrintedOrgChart = {
  leaders: readonly OrgChartBox[];
  areas: readonly OrgChartBox[];
  groups: readonly PrintedGroup[];
};

const BOXES_PER_ROW = 3;
/** Título, encargado y auxiliar de un recuadro, en renglones, con sus separaciones. */
const BOX_LINES = 5.5;
const LEADER_LINES = 6;

const STYLES = html`
  .leaders { display: flex; justify-content: center; gap: 14pt; }
  .leader { min-width: 32%; padding: 7pt 12pt; border-radius: 8pt; background: var(--accent); color: #fff; text-align: center; }
  .leader b { display: block; font-size: 1.25em; }
  .trunk { width: 0; height: 13pt; margin: 0 auto; border-left: 1.4pt solid var(--accent); }
  .chart h2 { display: flex; align-items: center; gap: 8pt; margin-bottom: 7pt; color: var(--accent); font-size: 1.1em; }
  .chart h2::before, .chart h2::after { content: ''; flex: 1; border-top: 1.4pt solid var(--accent); }
  .box { padding: calc(var(--padding) * 0.8) 8pt; border-top: 3pt solid var(--accent); }
  .box.empty { border-color: transparent; }
  .box h3 { margin-bottom: 2pt; color: var(--accent); }
  .box .manager { font-weight: 700; }
`;

export const renderOrgChart = ({ leaders, areas, groups }: PrintedOrgChart, context: PrintContext): string => {
  const { t } = context;
  const renderBox = ({ title, managers, helpers }: OrgChartBox): SafeHtml => html`<h3>${title}</h3>
    ${managers.map((name) => html`<div class="manager">${name}</div>`)}
    ${helpers.map((name) => html`<div><span class="label">${t('printing.assistant')}</span> ${name}</div>`)}`;

  const groupBoxes = groups.map(({ name, superintendent, assistant }): OrgChartBox => ({
    title: name, managers: [superintendent], helpers: assistant ? [assistant] : [],
  }));
  const branches = [
    { title: t('printing.areas'), boxes: areas },
    { title: t('printing.lists.preachingGroups.title'), boxes: groupBoxes },
  ].filter(({ boxes }) => boxes.length > 0);
  const rows = branches.reduce((sum, { boxes }) => sum + Math.ceil(boxes.length / BOXES_PER_ROW), 0);

  return renderPage({
    list: 'orgChart',
    context,
    size: fitPage({ rows, countLines: () => rows * BOX_LINES + LEADER_LINES, min: 8.5, max: 12 }),
    styles: STYLES,
    body: html`<div class="chart">
      ${leaders.length > 0 && html`<div class="leaders">${leaders.map(({ title, managers }) =>
        html`<section class="leader">${title}${managers.map((name) => html`<b>${name}</b>`)}</section>`)}</div>`}
      ${branches.map(({ title, boxes }, index) => html`
        ${index === 0 && leaders.length > 0 && html`<div class="trunk"></div>`}
        <h2>${title}</h2>${renderBoxes(boxes.map(renderBox), BOXES_PER_ROW)}`)}
    </div>`,
  });
};
