import type { AppTranslationKey } from '@/src/i18n/index';
import { renderDatedTable, TABLE_FONT_SIZE } from '@/src/modules/printing/templates/dated-table';
import { renderPage } from '@/src/modules/printing/templates/page';
import type { DatedPrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';
import type { HospitalityRoleKey, HospitalityScheduleItem } from '@/src/types/hospitality-microphones';

export type AttendantItem = Pick<HospitalityScheduleItem, 'meetingDate' | 'meetingType' | 'roleKey' | 'userNameSnapshot'>;

type Column = {
  title: AppTranslationKey;
  roles: readonly { key: HospitalityRoleKey; label?: AppTranslationKey }[];
};

const COLUMNS: readonly Column[] = [
  { title: 'printing.chairman', roles: [{ key: 'chairman' }] },
  {
    title: 'printing.attendants',
    roles: [
      { key: 'attendantAuditorium', label: 'printing.auditorium' },
      { key: 'attendantDoor', label: 'printing.door' },
      { key: 'attendantExtra', label: 'printing.extra' },
    ],
  },
  { title: 'printing.reader', roles: [{ key: 'watchtowerReader' }, { key: 'midweekBibleStudyReader' }] },
  { title: 'printing.microphones', roles: [{ key: 'microphoneOne' }, { key: 'microphoneTwo' }, { key: 'microphoneThree' }] },
  { title: 'printing.audioVideo', roles: [{ key: 'audioVideo' }] },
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

  const renderCell = (meeting: readonly AttendantItem[], { roles }: Column): SafeHtml =>
    html`${roles.flatMap(({ key, label }) =>
      meeting
        .filter(({ roleKey }) => roleKey === key)
        .map(({ userNameSnapshot }) => html`<div>${label && html`<span class="muted">${t(label)}:</span> `}${userNameSnapshot}</div>`)
    )}`;

  const rows = [...meetings.values()].map((meeting) => ({
    dateKey: meeting[0].meetingDate,
    isWeekend: meeting[0].meetingType === 'weekend',
    cells: columns.map((column) => renderCell(meeting, column)),
  }));

  return renderPage({
    title: t('printing.lists.attendants.title'),
    context,
    fontSize: TABLE_FONT_SIZE[context.months],
    body: renderDatedTable({ headers: columns.map(({ title }) => t(title)), rows, events, context }),
  });
};
