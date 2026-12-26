import { renderBoxes } from '@/src/modules/printing/templates/boxes';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { PrintedGroup } from '@/src/modules/printing/templates/preaching-groups';
import type { PrintContext } from '@/src/modules/printing/types/printing.types';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';

export type OrgChartBox = { title: string; managers: readonly string[]; helpers: readonly string[] };

export type PrintedOrgChart = {
  leaders: readonly OrgChartBox[];
  areas: readonly OrgChartBox[];
  groups: readonly PrintedGroup[];
};

export const renderOrgChart = ({ leaders, areas, groups }: PrintedOrgChart, context: PrintContext): string => {
  const { t } = context;
  const renderBox = ({ title, managers, helpers }: OrgChartBox): SafeHtml => html`<h2>${title}</h2>
    ${managers.map((name) => html`<div><b>${name}</b></div>`)}
    ${helpers.length > 0 && html`<div><span class="muted">${t('printing.assistant')}:</span> ${helpers.join(', ')}</div>`}`;

  const branches = [
    ...areas,
    ...groups.map(({ name, superintendent, assistant }) => ({
      title: name, managers: [superintendent], helpers: assistant ? [assistant] : [],
    })),
  ].map(renderBox);

  return renderPage({
    title: t('printing.lists.orgChart.title'),
    context,
    body: html`<div class="chart">
      ${leaders.length > 0 && html`<div class="boxes leaders">${leaders.map((leader) => html`<section class="box">${renderBox(leader)}</section>`)}</div>
      <div class="trunk"></div>`}
      <div class="branches">${renderBoxes(branches, 3)}</div>
    </div>`,
  });
};
