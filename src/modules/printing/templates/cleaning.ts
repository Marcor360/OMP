import { fitDatedTable, renderDatedTable } from '@/src/modules/printing/templates/dated-table';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { html } from '@/src/modules/printing/utils/safe-html';

const MAX_FONT_SIZE = 11;
const SEPARATOR = ' · ';

export type CleaningTurn = {
  dateKey: string;
  isWeekend: boolean;
  groupName: string;
  members: readonly string[];
};

export const renderCleaning = (
  turns: readonly CleaningTurn[],
  events: readonly PrintEvent[],
  context: DatedPrintContext
): string => {
  const { t } = context;
  const table = {
    columns: [
      { title: t('printing.group'), icon: 'people' as const, weight: 1 },
      { title: t('printing.assigned'), icon: 'sparkle' as const, weight: 3.6 },
    ],
    rows: turns.map(({ dateKey, isWeekend, groupName, members }) => {
      const names = members.join(SEPARATOR);
      return {
        dateKey,
        isWeekend,
        cells: [
          { lines: [groupName], markup: html`<span class="badge">${groupName}</span>` },
          { lines: names ? [names] : [], markup: html`${names}` },
        ],
      };
    }),
    events,
  };

  return renderPage({
    list: 'cleaning',
    context,
    size: fitDatedTable(table, context, MAX_FONT_SIZE),
    body: renderDatedTable(table, context),
  });
};
