import { renderDatedTable, TABLE_FONT_SIZE } from '@/src/modules/printing/templates/dated-table';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { html } from '@/src/modules/printing/utils/safe-html';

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
  const rows = turns.map(({ dateKey, isWeekend, groupName, members }) => ({
    dateKey,
    isWeekend,
    cells: [html`<b>${groupName}</b>`, html`${members.join(' · ')}`],
  }));

  return renderPage({
    title: t('printing.lists.cleaning.title'),
    context,
    fontSize: TABLE_FONT_SIZE[context.months],
    body: renderDatedTable({ headers: [t('printing.group'), t('printing.assigned')], rows, events, context }),
  });
};
