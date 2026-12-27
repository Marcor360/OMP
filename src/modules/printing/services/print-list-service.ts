import { eventDay } from '@/functions/src/shared/event-planning';
import type { I18nContextType } from '@/src/i18n/index';
import { getCleaningGroups } from '@/src/modules/cleaning/services/cleaning-service';
import {
  getDepartmentAssignments,
  getDepartments,
} from '@/src/modules/organization/services/organizationService';
import { getAreaName } from '@/src/modules/organization/utils/organizationLabels';
import { buildOrganizationOverview } from '@/src/modules/organization/utils/organizationOverview';
import { renderAttendants } from '@/src/modules/printing/templates/attendants';
import { renderCleaning } from '@/src/modules/printing/templates/cleaning';
import { renderMidweek } from '@/src/modules/printing/templates/midweek';
import { renderOrgChart } from '@/src/modules/printing/templates/org-chart';
import { renderPreachingGroups } from '@/src/modules/printing/templates/preaching-groups';
import type {
  DatedPrintContext,
  PrintContext,
  PrintEvent,
  PrintListKey,
} from '@/src/modules/printing/types/printing.types';
import { toMidweekProgram, toPrintedGroups } from '@/src/modules/printing/utils/print-mappers';
import { formatPrintPeriod, type PrintPeriod } from '@/src/modules/printing/utils/print-period';
import { getPublishedCleaningItemsInRange } from '@/src/services/cleaning/cleaning-schedule-service';
import { getCongregationDisplayName } from '@/src/services/congregations/congregations-service';
import { getActiveEvents } from '@/src/services/events/events-service';
import { getPublishedHospitalityItemsInRange } from '@/src/services/hospitality-microphones/hospitality-microphones-service';
import { getMidweekMeetingsByWeek } from '@/src/services/meetings/midweek-meetings-service';
import { getPreachingGroups } from '@/src/services/territories/territories-service';
import { getActiveCongregationUsers } from '@/src/services/users/active-users-service';
import type { CongregationEventType } from '@/src/types/event';

/** Tres meses son unas 27 reuniones de ambos tipos. */
const MAX_MEETINGS = 80;
const ASSEMBLY_TYPES: readonly CongregationEventType[] = ['asamblea_circuito', 'asamblea_regional'];

type Range = { congregationId: string; startDate: string; endDate: string };

export type PrintListRequest = {
  list: PrintListKey;
  congregationId: string;
  period: PrintPeriod;
  startMinutes?: number;
  i18n: Pick<I18nContextType, 'language' | 'locale' | 't'>;
};

const getAssemblies = async ({ congregationId, startDate, endDate }: Range, t: PrintContext['t']): Promise<PrintEvent[]> =>
  (await getActiveEvents(congregationId))
    .filter(({ type }) => ASSEMBLY_TYPES.includes(type))
    .map((event) => ({
      title: event.title ?? t(`events.type.${event.type}`),
      startKey: eventDay(event.startDate.toDate()),
      endKey: eventDay(event.endDate.toDate()),
    }))
    .filter(({ startKey, endKey }) => startKey <= endDate && endKey >= startDate);

const printAttendants = async (range: Range, context: DatedPrintContext): Promise<string | null> => {
  const [items, assemblies] = await Promise.all([
    getPublishedHospitalityItemsInRange(range), getAssemblies(range, context.t),
  ]);
  return items.length > 0 ? renderAttendants(items, assemblies, context) : null;
};

const printCleaning = async (range: Range, context: DatedPrintContext): Promise<string | null> => {
  const [items, assemblies, groups, users] = await Promise.all([
    getPublishedCleaningItemsInRange(range),
    getAssemblies(range, context.t),
    getCleaningGroups(range.congregationId),
    getActiveCongregationUsers(range.congregationId),
  ]);
  if (items.length === 0) return null;

  const groupsById = new Map(groups.map((group) => [group.id, group]));
  return renderCleaning(items.map((item) => {
    const memberIds = new Set(groupsById.get(item.cleaningGroupId)?.memberIds);
    return {
      dateKey: item.meetingDate,
      isWeekend: item.meetingType === 'weekend',
      groupName: item.cleaningGroupName,
      members: users.filter(({ uid }) => memberIds.has(uid)).map(({ displayName }) => displayName),
    };
  }), assemblies, context);
};

const printMidweek = async (range: Range, period: PrintPeriod, context: DatedPrintContext): Promise<string | null> => {
  const [meetings, assemblies] = await Promise.all([
    getMidweekMeetingsByWeek(range.congregationId, period.startDate, period.endDate, {
      publishedOnly: true, maxItems: MAX_MEETINGS,
    }),
    getAssemblies(range, context.t),
  ]);
  if (meetings.length === 0) return null;
  return renderMidweek(meetings.map((meeting) => toMidweekProgram(meeting, context.t)), assemblies, context);
};

const printPreachingGroups = async (congregationId: string, context: PrintContext): Promise<string | null> => {
  const groups = toPrintedGroups(await getPreachingGroups(congregationId));
  return groups.length > 0 ? renderPreachingGroups(groups, context) : null;
};

const printOrgChart = async (congregationId: string, context: PrintContext): Promise<string | null> => {
  const { t } = context;
  const [departments, assignments, groups] = await Promise.all([
    getDepartments(congregationId), getDepartmentAssignments(congregationId), getPreachingGroups(congregationId),
  ]);
  const { leaders, areas } = buildOrganizationOverview(departments, assignments);
  if (leaders.length + areas.length === 0) return null;

  const names = (people: readonly { displayName: string }[]) => people.map(({ displayName }) => displayName);
  return renderOrgChart({
    leaders: leaders.map(({ displayName, position }) => ({
      title: t(`servicePosition.${position}`), managers: [displayName], helpers: [],
    })),
    areas: areas.map((area) => ({
      title: getAreaName(area, t), managers: names(area.managers), helpers: names(area.helpers),
    })),
    groups: toPrintedGroups(groups),
  }, context);
};

/** Documento HTML de la lista pedida, o `null` si no hay nada publicado que imprimir. */
export const buildPrintableList = async ({
  list, congregationId, period, startMinutes, i18n: { language, locale, t },
}: PrintListRequest): Promise<string | null> => {
  const congregationName = await getCongregationDisplayName(congregationId);
  const context: PrintContext = { congregationName, language, locale, t };
  const datedContext: DatedPrintContext = {
    ...context, months: period.months, periodLabel: formatPrintPeriod(period, locale), startMinutes,
  };
  const range: Range = { congregationId, startDate: period.startKey, endDate: period.endKey };

  switch (list) {
    case 'attendants': return printAttendants(range, datedContext);
    case 'midweek': return printMidweek(range, period, datedContext);
    case 'cleaning': return printCleaning(range, datedContext);
    case 'preachingGroups': return printPreachingGroups(congregationId, context);
    case 'orgChart': return printOrgChart(congregationId, context);
  }
};
