import { renderBoxes } from '@/src/modules/printing/templates/boxes';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { PrintContext } from '@/src/modules/printing/types/printing.types';
import { html } from '@/src/modules/printing/utils/safe-html';

export type PrintedGroup = {
  name: string;
  superintendent: string;
  assistant?: string;
  members: readonly string[];
};

export const renderPreachingGroups = (groups: readonly PrintedGroup[], context: PrintContext): string => {
  const { t } = context;
  const boxes = groups.map(({ name, superintendent, assistant, members }) => html`<h2>${name}</h2>
    <p><span class="muted">${t('printing.superintendent')}:</span> <b>${superintendent}</b></p>
    ${assistant && html`<p><span class="muted">${t('printing.assistant')}:</span> <b>${assistant}</b></p>`}
    ${members.length > 0 && html`<ul class="members">${members.map((member) => html`<li>${member}</li>`)}</ul>`}
    <p class="place muted">${t('printing.meetingPlace')}:</p>`);

  return renderPage({ title: t('printing.lists.preachingGroups.title'), context, body: renderBoxes(boxes, 2) });
};
