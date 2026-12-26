import type { AppTranslationKey } from '@/src/i18n/index';
import { fitDatedTable, renderDatedTable, type DatedCell } from '@/src/modules/printing/templates/dated-table';
import type { PrintIcon } from '@/src/modules/printing/templates/icons';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { html } from '@/src/modules/printing/utils/safe-html';
import type { HospitalityRoleKey, HospitalityScheduleItem } from '@/src/types/hospitality-microphones';

export type AttendantItem = Pick<HospitalityScheduleItem, 'meetingDate' | 'meetingType' | 'roleKey' | 'userNameSnapshot'>;

type Column = {
  title: AppTranslationKey;
  icon: PrintIcon;
  weight: number;
  roles: readonly { key: HospitalityRoleKey; label?: AppTranslationKey }[];
};

const MAX_FONT_SIZE = 10.75;

const COLUMNS: readonly Column[] = [
  { title: 'printing.chairman', icon: 'person', weight: 1, roles: [{ key: 'chairman' }] },
  {
    title: 'printing.attendants',
    icon: 'door',
    weight: 1.35,
    roles: [
      { key: 'attendantAuditorium', label: 'printing.auditorium' },
      { key: 'attendantDoor', label: 'printing.door' },
      { key: 'attendantExtra', label: 'printing.extra' },
    ],
  },
  {
    title: 'printing.reader',
    icon: 'book',
    weight: 1,
    roles: [{ key: 'watchtowerReader' }, { key: 'midweekBibleStudyReader' }],
  },
  {
    title: 'printing.microphones',
    icon: 'microphone',
    weight: 1,
    roles: [{ key: 'microphoneOne' }, { key: 'microphoneTwo' }, { key: 'microphoneThree' }],
  },
  { title: 'printing.audioVideo', icon: 'screen', weight: 1, roles: [{ key: 'audioVideo' }] },
];

export const renderAttendants = (
  items: readonly AttendantItem[],
  events: readonly PrintEvent[],
  context: DatedPrintContext
): string => {
  const { t } = context;
  const usedRoles = new Set(items.map(({ roleKey }) => roleKey));
  const columns = COLUMNS.filter(({ roles }) => roles.some(({ key }) => usedRoles.has(key)));

  const meetings = new Map<string, AttendantItem[]>();
  items.forEach((item) => {
    const key = `${item.meetingDate}/${item.meetingType}`;
    meetings.set(key, [...(meetings.get(key) ?? []), item]);
  });

  const toCell = (meeting: readonly AttendantItem[], { roles }: Column): DatedCell => {
    const posts = roles.flatMap(({ key, label }) =>
      meeting
        .filter(({ roleKey }) => roleKey === key)
        .map(({ userNameSnapshot }) => ({ name: userNameSnapshot, label: label && t(label) })));
    return {
      lines: posts.map(({ name, label = '' }) => label + name),
      markup: html`${posts.map(({ name, label }) => html`<div>${label && html`<span class="label">${label}</span> `}${name}</div>`)}`,
    };
  };

  const table = {
    columns: columns.map(({ title, icon, weight }) => ({ title: t(title), icon, weight })),
    rows: [...meetings.values()].map((meeting) => ({
      dateKey: meeting[0].meetingDate,
      isWeekend: meeting[0].meetingType === 'weekend',
      cells: columns.map((column) => toCell(meeting, column)),
    })),
    events,
  };

  return renderPage({
    list: 'attendants',
    context,
    size: fitDatedTable(table, context, MAX_FONT_SIZE),
    body: renderDatedTable(table, context),
  });
};
