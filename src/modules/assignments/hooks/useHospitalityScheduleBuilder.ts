import { assignRole, type AutomaticRoles, clearAutomatic, countAutomatic, markAutomatic } from '../utils/automatic-assignments';
import { completePlanningMatch, type PlanningSlot } from '../utils/planning-match';
import { draftNamespace, type LocalPlanningDraft, latestPlanningDraft, planningDraftKey, readPlanningDraft, restoreSelections, selectionEdits, writePlanningDraft, type DraftLocation } from '../utils/hospitality-local-draft';
import { meetingStartMinute, programReservations } from '@/functions/src/shared/participation';
import { unavailableUserIdsOn } from '@/functions/src/shared/unavailability';
import { isHospitalityMicrophonesControlledReader } from '../utils/meeting-readers';
import { choiceKey, explainAutomaticChoices } from '../utils/choice-explanations';
import {
  buildPlanningMonths,
  hasEmptyMonth,
  type PlanningMonth,
  planningMonthLabel,
  rangeAfterCreating,
  toPlanningMeeting,
} from '../utils/planning-months';
import { createParticipationTally, isAvailableForSlot, isCandidateForSlot } from '../utils/planning-fairness';
import { explainHospitalityVacancies, unavailableForRole } from '../utils/vacancy-diagnostics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n';
import { getPlanningAvailability } from '@/src/services/hospitality-microphones/planning-availability';
import type { PlanningAvailability } from '@/functions/src/shared/participation';
import {
  archiveHospitalitySchedule,
  assignPublishedHospitalityAssignment,
  ensurePlanningMeetings,
  getHospitalityScheduleItems,
  getHospitalitySchedules,
  publishHospitalitySchedule,
  saveHospitalityScheduleDraft,
  substituteHospitalityAssignment,
} from '@/src/services/hospitality-microphones/hospitality-microphones-service';
import type {
  DroppedHospitalityScheduleItem,
  SaveHospitalityScheduleDraftItem,
} from '@/src/services/repositories/ports/hospitality-schedule-repository.port';
import { timestampToDate } from '@/src/services/meetings/meeting.mapper';
import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import { validatePlanningWindow } from '@/src/services/planning/operational-planning-service';
import {
  type ActiveCongregationUser,
  getActiveCongregationUsers,
} from '@/src/services/users/active-users-service';
import type {
  HospitalityMeetingType,
  HospitalityOptionalRoles,
  HospitalityRoleKey,
  HospitalitySchedule,
  HospitalityScheduleItem,
} from '@/src/types/hospitality-microphones';
import type { Meeting } from '@/src/types/meeting';
import { formatDateKey, parseDateKey } from '@/src/utils/dates/date-key';
import type { PlanningMeetingCandidate } from '@/functions/src/shared/planning-meetings';
import { getWeekRangeForDate } from '@/src/utils/dates/week-range';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import {
  canEditHospitalityAssignments,
  canManageHospitalityMicrophones,
} from '@/src/utils/permissions/permissions';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

export type HospitalityPlanningRow = {
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  meetingType: HospitalityMeetingType;
  program?: ReturnType<typeof programReservations>;
  /** Personas con una ausencia registrada ese día. */
  unavailable?: ReadonlySet<string>;
  chairmanUserId?: string;
  assignments: Partial<Record<HospitalityRoleKey, string>>;
  // Conserva el doc.id de Firestore; nunca se deriva de la celda renderizada.
  assignmentItemIds: Partial<Record<HospitalityRoleKey, string>>;
  automatic?: AutomaticRoles;
  /** Personas que ya vienen del programa de la reunión (presidente y lector). */
  meetingSelections?: Partial<Record<HospitalityRoleKey, string>>;
};

export type HospitalityWeekGroup = {
  key: string;
  label: string;
  rows: HospitalityPlanningRow[];
};

export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export const DEFAULT_OPTIONAL_ROLES: HospitalityOptionalRoles = {
  microphoneThree: false,
  attendantExtra: false,
};

export const buildCommonRoles = (
  optionalRoles: HospitalityOptionalRoles
): HospitalityRoleKey[] => [
  'chairman',
  'microphoneOne',
  'microphoneTwo',
  ...(optionalRoles.microphoneThree ? (['microphoneThree'] as const) : []),
  'attendantDoor',
  'attendantAuditorium',
  ...(optionalRoles.attendantExtra ? (['attendantExtra'] as const) : []),
  'audioVideo',
];

export const rolesForMeetingType = (
  meetingType: HospitalityMeetingType,
  optionalRoles: HospitalityOptionalRoles = DEFAULT_OPTIONAL_ROLES
): HospitalityRoleKey[] => {
  const commonRoles = buildCommonRoles(optionalRoles);
  return meetingType === 'midweek'
    ? [...commonRoles, 'midweekBibleStudyReader']
    : [...commonRoles, 'watchtowerReader'];
};

const todayKey = (): string => formatDateKey(new Date());

/**
 * La ventana operativa admite maximo 2 meses calendario y 62 dias.
 * El ultimo dia del mes siguiente al de inicio cumple siempre ambas reglas
 * (peor caso: 1-jul -> 31-ago = 62 dias exactos).
 */
const defaultEndDateKey = (startKey: string): string => {
  const start = parseDateKey(startKey) ?? new Date();
  return formatDateKey(new Date(start.getFullYear(), start.getMonth() + 2, 0));
};

const toDate = (value: unknown): Date => timestampToDate(value) ?? new Date();

const getMeetingType = (meeting: Meeting): HospitalityMeetingType =>
  meeting.type === 'midweek' || meeting.meetingCategory === 'midweek' ? 'midweek' : 'weekend';

const getMostFrequentMeetingDay = (
  meetings: Meeting[],
  meetingType: HospitalityMeetingType,
  fallback: number
): number => {
  const counts = new Map<number, number>();
  meetings
    .filter((meeting) => getMeetingType(meeting) === meetingType)
    .forEach((meeting) => {
      const day = toDate(meeting.meetingDate ?? meeting.startDate).getDay();
      counts.set(day, (counts.get(day) ?? 0) + 1);
    });

  return Array.from(counts.entries()).reduce(
    (mostFrequent, current) => current[1] > mostFrequent[1] ? current : mostFrequent,
    [fallback, 0]
  )[0];
};

export const buildRowsFromMeetings = (
  meetings: Meeting[],
  items: HospitalityScheduleItem[] = [],
  optionalRoles: HospitalityOptionalRoles = DEFAULT_OPTIONAL_ROLES,
  includeProgramSelections = true
): HospitalityPlanningRow[] => {
  const selectedByKey = new Map(
    items.filter((item) => item.status === 'scheduled').map((item) => [
      item.meetingId
        ? `${item.meetingId}-${item.roleKey}`
        : `${item.meetingDate}-${item.meetingType}-${item.roleKey}`,
      { userId: item.userId, itemId: item.id, automatic: item.automatic },
    ])
  );

  return meetings.map((meeting) => {
    const meetingType = getMeetingType(meeting);
    const meetingDate = formatDateKey(toDate(meeting.meetingDate ?? meeting.startDate));
    const assignments: Partial<Record<HospitalityRoleKey, string>> = {};
    const assignmentItemIds: Partial<Record<HospitalityRoleKey, string>> = {};
    const automatic: AutomaticRoles = {};
    const meetingSelections: Partial<Record<HospitalityRoleKey, string>> = {};

    rolesForMeetingType(meetingType, optionalRoles).forEach((roleKey) => {
      const selected = selectedByKey.get(`${meeting.id}-${roleKey}`)
        ?? selectedByKey.get(`${meetingDate}-${meetingType}-${roleKey}`);
      assignments[roleKey] = selected?.userId;
      assignmentItemIds[roleKey] = selected?.itemId;
      if (selected?.automatic) automatic[roleKey] = true;
    });

    if (includeProgramSelections) meetingSelections.chairman = meeting.chairmanUserId;
    const readerRole = meetingType === 'weekend' ? 'watchtowerReader' : 'midweekBibleStudyReader';
    for (const section of includeProgramSelections ? meeting.sections ?? [] : []) {
      if (section.isEnabled === false) continue;
      const reader = section.assignments.find(isHospitalityMicrophonesControlledReader);
      meetingSelections[readerRole] ??= reader?.assignees.find(person => person.assigneeUserId)?.assigneeUserId;
    }
    assignments.chairman ??= meetingSelections.chairman;
    assignments[readerRole] ??= meetingSelections[readerRole];
    return {
      program: programReservations(meeting.sections, meetingStartMinute(meeting.startDate ? toDate(meeting.startDate) : undefined)),
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      meetingDate,
      meetingType,
      chairmanUserId: typeof (meeting as Meeting & { chairmanUserId?: unknown }).chairmanUserId === 'string'
        ? (meeting as Meeting & { chairmanUserId: string }).chairmanUserId
        : undefined,
      assignments,
      assignmentItemIds,
      automatic,
      meetingSelections,
    };
  });
};

export function fillHospitalityVacancies(
  rows: HospitalityPlanningRow[], users: ActiveCongregationUser[], optional: HospitalityOptionalRoles,
  outgoing: Record<string, Set<string>>, history: PlanningAvailability['history'] = []
): HospitalityPlanningRow[] {
  const tally = createParticipationTally(history);
  const ordered = [...rows].sort((a, b) => a.meetingDate.localeCompare(b.meetingDate) || a.meetingId.localeCompare(b.meetingId));
  const uniqueUsers = [...new Map(users.map(user => [user.uid, user])).values()];
  const planned = new Set<string>();
  for (const row of ordered) {
    for (const role of rolesForMeetingType(row.meetingType, optional)) {
      const uid = row.assignments[role];
      if (uid) {
        tally.record(uid, row.meetingDate);
        planned.add(uid);
      }
    }
  }
  const monthKeys = [...new Set(ordered.map(row => row.meetingDate.slice(0, 7)))];
  const capacities = uniqueUsers.flatMap(user => {
    if (!user.isActive || !user.participation || user.participation.exhausted) return [];
    const monthly = Object.fromEntries(monthKeys.map(month => [
      month, Math.max(0, user.participation!.monthlyLimit - tally.count(user.uid, month)),
    ]));
    const total = user.participation.once ? (planned.has(user.uid) ? 0 : 1) : Object.values(monthly).reduce((sum, value) => sum + value, 0);
    return [{ uid: user.uid, monthly, total }];
  });
  const slots: PlanningSlot[] = ordered.flatMap(row => rolesForMeetingType(row.meetingType, optional)
    .filter(role => !row.assignments[role])
    .map(role => ({
      id: choiceKey(row.meetingId, role), meeting: row.meetingId, month: row.meetingDate.slice(0, 7),
      candidates: uniqueUsers.filter(user => isAvailableForSlot(row, row.assignments, role, user, outgoing))
        .map(user => user.uid).sort(tally.compare(row.meetingDate.slice(0, 7))),
    })));
  const preferred = new Map<string, string>();
  const filled = new Map<string, HospitalityPlanningRow>();
  for (const row of ordered) {
    const assignments = { ...row.assignments };
    const vacancies = rolesForMeetingType(row.meetingType, optional)
      .filter(role => !assignments[role])
      .map(role => ({
        role,
        candidates: uniqueUsers
          .filter(user => isCandidateForSlot(row, assignments, role, user, outgoing, tally, planned))
          .map(user => user.uid),
      }))
      .sort((left, right) => left.candidates.length - right.candidates.length);
    for (const { role, candidates } of vacancies) {
      const [uid] = candidates.filter(candidate => !Object.values(assignments).includes(candidate))
        .sort(tally.compare(row.meetingDate.slice(0, 7)));
      if (uid) {
        assignments[role] = uid;
        preferred.set(choiceKey(row.meetingId, role), uid);
        planned.add(uid);
        tally.record(uid, row.meetingDate);
      }
    }
    filled.set(row.meetingId, { ...row, assignments });
  }
  if (preferred.size === slots.length) return rows.map(row => filled.get(row.meetingId)!);
  const matched = completePlanningMatch(slots, capacities, preferred);
  return rows.map(row => {
    const assignments = { ...row.assignments };
    for (const role of rolesForMeetingType(row.meetingType, optional)) {
      if (!assignments[role]) {
        const uid = matched.get(choiceKey(row.meetingId, role));
        if (uid) assignments[role] = uid;
      }
    }
    return { ...row, assignments };
  });
}

export const buildItemsFromRows = (params: {
  rows: HospitalityPlanningRow[];
  optionalRoles: HospitalityOptionalRoles;
}): SaveHospitalityScheduleDraftItem[] =>
  params.rows.flatMap((row) =>
    rolesForMeetingType(row.meetingType, params.optionalRoles).flatMap((roleKey) => {
      const userId = row.assignments[roleKey];
      if (!userId) return [];

      return [{
        meetingId: row.meetingId,
        meetingDate: row.meetingDate,
        meetingType: row.meetingType,
        roleKey,
        userId,
        ...(row.automatic?.[roleKey] ? { automatic: true as const } : {}),
      }];
    })
  );

export const publishedAssignmentAction = (
  row: HospitalityPlanningRow,
  roleKey: HospitalityRoleKey
): 'assign' | 'substitute' => row.assignmentItemIds[roleKey] ? 'substitute' : 'assign';

export const selectInitialHospitalitySchedule = (
  schedules: HospitalitySchedule[],
  today = todayKey()
): HospitalitySchedule | null => {
  const inCurrentRange = schedules.filter(
    (schedule) => schedule.startDate <= today && schedule.endDate >= today
  );
  const recency = (schedule: HospitalitySchedule): number =>
    typeof schedule.createdAt?.toMillis === 'function'
      ? schedule.createdAt.toMillis()
      : Date.parse(schedule.startDate);
  return inCurrentRange
    .filter((schedule) => schedule.status === 'published')
    .sort((left, right) => recency(right) - recency(left))[0]
    ?? inCurrentRange
      .filter((schedule) => schedule.status === 'draft')
      .sort((left, right) => recency(right) - recency(left))[0]
    ?? null;
};

const compactDate = (dateKey: string, locale: string): string => {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  const value = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date).replace(/\./g, '');
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const weekLabel = (dateKey: string, locale: string): string => {
  const range = getWeekRangeForDate(dateKey);
  const start = parseDateKey(range.weekStartDate);
  const end = parseDateKey(range.weekEndDate);
  if (!start || !end) return dateKey;
  const startDay = start.getDate();
  const endDay = end.getDate();
  const startMonth = start.toLocaleDateString(locale, { month: 'short' }).replace('.', '');
  const endMonth = end.toLocaleDateString(locale, { month: 'short' }).replace('.', '');
  return startMonth === endMonth
    ? `${startDay}–${endDay} ${endMonth}`
    : `${startDay} ${startMonth}–${endDay} ${endMonth}`;
};

export const groupRowsByWeek = (
  rows: HospitalityPlanningRow[],
  locale = 'es-MX' /* default locale */
): HospitalityWeekGroup[] => {
  const groups = new Map<string, HospitalityPlanningRow[]>();
  rows.forEach((row) => {
    const key = getWeekRangeForDate(row.meetingDate).weekStartDate;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  });
  return Array.from(groups.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, groupedRows]) => ({ key, label: weekLabel(key, locale), rows: groupedRows }));
};

type PickerTarget = { rowId: string; roleKey: HospitalityRoleKey } | null;
type SaveDraftOutcome = {
  schedule: HospitalitySchedule;
  droppedItems: DroppedHospitalityScheduleItem[];
};

export function useHospitalityScheduleBuilder() {
  const { appUser, congregationId, uid, loadingProfile, profileError } = useUser();
  const { locale, t } = useI18n();
  const canEdit = canEditHospitalityAssignments(appUser);
  const canPublish = canManageHospitalityMicrophones(appUser);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [generatingMeetings, setGeneratingMeetings] = useState(false);
  const [substituting, setSubstituting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<ActiveCongregationUser[]>([]);
  const [schedules, setSchedules] = useState<HospitalitySchedule[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<HospitalitySchedule | null>(null);
  const [title, setTitle] = useState(t('hospitality.scheduleTitle'));
  const [startDate, setStartDate] = useState(todayKey());
  const [endDate, setEndDate] = useState(defaultEndDateKey(todayKey()));
  const [midweekDay, setMidweekDay] = useState(3);
  const [weekendDay, setWeekendDay] = useState(0);
  const [optionalRoles, setOptionalRoles] = useState<HospitalityOptionalRoles>(DEFAULT_OPTIONAL_ROLES);
  const [rows, setRows] = useState<HospitalityPlanningRow[]>([]);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [history, setHistory] = useState<PlanningAvailability['history']>([]);
  const [outgoingByDate, setOutgoingByDate] = useState<Record<string, Set<string>>>({});
  const loadedScopeRef = useRef<string | null>(null);
  /** Periodo y reuniones de la última carga; con ellos se sabe qué meses faltan por crear. */
  const [loadedPeriod, setLoadedPeriod] = useState<{ start: string; end: string; meetings: PlanningMeetingCandidate[] } | null>(null);
  const [monthsPanel, setMonthsPanel] = useState<'auto' | 'open' | 'closed'>('auto');
  /** Si la persona eligió los días, una carga no los cambia por los más usados. */
  const daysChosenRef = useRef(false);

  const namespace = uid && congregationId ? draftNamespace(uid, congregationId) : null;
  const loadedDraft = useRef<{ key: string; location: DraftLocation; baseTitle: string; baseOptions: HospitalityOptionalRoles; base: HospitalityPlanningRow[] } | null>(null);
  const loadSequence = useRef(0);
  const [draftNotice, setDraftNotice] = useState('');
  const usersById = useMemo(() => new Map(users.map((user) => [user.uid, user])), [users]);
  const isPublishedView = selectedSchedule?.status === 'published'
    && selectedSchedule.startDate === startDate
    && selectedSchedule.endDate === endDate;

  const loadSchedules = useCallback(async (): Promise<HospitalitySchedule[]> => {
    if (!congregationId) return [];
    const loadedSchedules = await getHospitalitySchedules(congregationId, {
      canManage: canPublish,
    });
    setSchedules(loadedSchedules);
    return loadedSchedules;
  }, [canPublish, congregationId]);

  const loadRows = useCallback(async (params?: {
    forceMeetingsFromServer?: boolean;
    rangeStart?: string;
    rangeEnd?: string;
    schedule?: HospitalitySchedule | null;
    optionalRoles?: HospitalityOptionalRoles;
    autoFill?: boolean;
    /** Selecciones en pantalla cuyos puestos automáticos se vuelven a repartir con datos recientes. */
    redoFrom?: LocalPlanningDraft;
  }) => {
    if (!congregationId || !namespace || !canEdit) return;
    const request = ++loadSequence.current;
    const rangeStart = params?.rangeStart ?? startDate;
    const rangeEnd = params?.rangeEnd ?? endDate;
    const effectiveOptionalRoles = params?.optionalRoles ?? optionalRoles;
    const parsedStart = parseDateKey(rangeStart);
    const parsedEnd = parseDateKey(rangeEnd);
    if (!parsedStart || !parsedEnd || parsedStart > parsedEnd) {
      showAlert(t('hospitality.scheduleInvalidRangeTitle'), t('hospitality.scheduleInvalidRangeMsg'));
      return;
    }
    parsedStart.setHours(0, 0, 0, 0);
    parsedEnd.setHours(23, 59, 59, 999);
    setLoading(true);
    setError(null);
    try {
      const location = { scheduleId: params?.schedule?.id ?? null, start: rangeStart, end: rangeEnd };
      const key = planningDraftKey(namespace, location);
      const [loadedMeetings, loadedItems, availability, local, refreshedUsers] = await Promise.all([
        // Semanas completas: una reunión fuera del periodo también cuenta para no duplicar esa semana.
        getMeetingsByWeek(congregationId, getWeekRangeForDate(rangeStart).startDate, getWeekRangeForDate(rangeEnd).endDate, {
          includeMidweek: true,
          publicationStatus: 'all',
          forceServer: params?.forceMeetingsFromServer ?? false,
          maxItems: 120,
        }),
        params?.schedule
          ? getHospitalityScheduleItems({ congregationId, scheduleId: params.schedule.id })
          : Promise.resolve([]),
        getPlanningAvailability(congregationId, rangeStart, rangeEnd, params?.schedule?.id),
        params?.redoFrom ?? (params?.schedule?.status === 'published' ? null : readPlanningDraft(key)),
        (params?.autoFill || params?.redoFrom) && params?.schedule?.status !== 'published' ? getActiveCongregationUsers(congregationId, { forceServer: true }) : null,
      ]);
      if (request !== loadSequence.current) return;
      const baseTitle = params?.schedule?.title ?? t('hospitality.scheduleTitle');
      const baseOptions = params?.schedule?.optionalRoles ?? DEFAULT_OPTIONAL_ROLES;
      const sameOptions = (a: HospitalityOptionalRoles, b?: HospitalityOptionalRoles) =>
        a.attendantExtra === b?.attendantExtra && a.microphoneThree === b?.microphoneThree;
      const keepOptions = local && (!params?.schedule || sameOptions(baseOptions, local.baseOptions));
      const keepTitle = local && (!params?.schedule || baseTitle === local.baseTitle);
      const nextRows = buildRowsFromMeetings(loadedMeetings, loadedItems, keepOptions ? local.optionalRoles : effectiveOptionalRoles, params?.schedule?.status !== 'published')
        .filter((row) => row.meetingDate >= todayKey() && row.meetingDate >= rangeStart && row.meetingDate <= rangeEnd)
        .map((row) => ({ ...row, unavailable: unavailableUserIdsOn(availability.unavailable, row.meetingDate) }));
      const nextOutgoing: Record<string, Set<string>> = {};
      nextRows.filter((row) => row.meetingType === 'weekend').forEach((row) => {
        nextOutgoing[row.meetingDate] = new Set(
          availability.outgoingTalks
            .filter((talk) => row.meetingDate >= talk.weekStartDate && row.meetingDate <= talk.weekEndDate)
            .map((talk) => talk.speakerUserId)
        );
      });
      const visible = new Set(nextRows.map(row => row.meetingId));
      const nextHistory = [...availability.history, ...loadedItems.filter(item => item.status !== 'cancelled'
        && (!item.meetingId || !visible.has(item.meetingId)) && item.meetingDate < todayKey())
        .map(item => ({ uid: item.userId, date: item.meetingDate }))];
      setHistory(nextHistory);
      if (refreshedUsers) setUsers(refreshedUsers);
      loadedDraft.current = params?.schedule?.status === 'published' ? null : { key, location, baseTitle, baseOptions, base: nextRows };
      const restored = restoreSelections(nextRows, local?.edits ?? []);
      // An existing local draft (including intentional clears) is restored, never silently regenerated.
      const redo = Boolean(params?.redoFrom && refreshedUsers);
      const autoGenerate = redo || Boolean(params?.autoFill && refreshedUsers && !local && !params?.schedule);
      const fixedRows = redo ? clearAutomatic(restored.rows) : restored.rows;
      const generatedRows = autoGenerate
        ? markAutomatic(fixedRows, fillHospitalityVacancies(fixedRows, refreshedUsers!, effectiveOptionalRoles, nextOutgoing, nextHistory))
        : restored.rows;
      setRows(generatedRows);
      if (local) {
        setTitle(keepTitle ? local.title : baseTitle);
        setOptionalRoles(keepOptions ? local.optionalRoles : effectiveOptionalRoles);
      }
      setDraftNotice(local ? t(restored.conflicts ? 'hospitality.localConflict' : 'hospitality.localSaved', {
        time: new Date(local.savedAt).toLocaleString(locale), count: restored.conflicts, positions: restored.conflictingEdits.map(edit => {
          const row = nextRows.find(entry => entry.meetingId === edit.meeting);
          return [row?.meetingDate, t(`hospitality.roles.${edit.role}`)].filter(Boolean).join(' · ');
        }).join(', '),
      }) : '');
      if (autoGenerate) {
        const savedAt = Date.now();
        const edits = selectionEdits(nextRows, generatedRows);
        // Un conflicto significa que una selección local no se conservó: ese aviso va primero.
        const readyNotice = !redo ? t('hospitality.autoDraftReady', { count: edits.length })
          : restored.conflicts ? null
            : t('hospitality.redoAutomaticReady', { count: countAutomatic(generatedRows, row => rolesForMeetingType(row.meetingType, effectiveOptionalRoles)) });
        if (redo || edits.length > 0) {
          try {
            await writePlanningDraft(key, { ...location, edits, baseTitle, baseOptions,
              title: title, optionalRoles: effectiveOptionalRoles, savedAt });
            if (readyNotice && request === loadSequence.current) setDraftNotice(readyNotice);
          } catch {
            if (request === loadSequence.current) setDraftNotice(t('hospitality.localFailed'));
          }
        } else {
          setDraftNotice(t('hospitality.autoDraftReady', { count: 0 }));
        }
      }
      if (request !== loadSequence.current) return;
      setOutgoingByDate(nextOutgoing);
      setLoadedPeriod({
        start: rangeStart,
        end: rangeEnd,
        meetings: loadedMeetings.flatMap((meeting) =>
          toPlanningMeeting(meeting, formatDateKey(toDate(meeting.meetingDate ?? meeting.startDate))) ?? []),
      });
      if (!daysChosenRef.current) {
        setMidweekDay(getMostFrequentMeetingDay(loadedMeetings, 'midweek', 3));
        setWeekendDay(getMostFrequentMeetingDay(loadedMeetings, 'weekend', 0));
      }
    } catch (requestError) {
      if (request === loadSequence.current) setError(formatFirestoreError(requestError));
    } finally {
      if (request === loadSequence.current) setLoading(false);
    }
  }, [canEdit, congregationId, namespace, locale, endDate, optionalRoles, startDate, t, title]);

  const loadCurrentRange = useCallback(async (autoFill = false) => {
    const scheduleForRange = selectedSchedule
      && selectedSchedule.startDate === startDate
      && selectedSchedule.endDate === endDate
      ? selectedSchedule
      : null;

    if (!scheduleForRange && selectedSchedule) {
      setSelectedSchedule(null);
    }

    await loadRows({
      forceMeetingsFromServer: true,
      rangeStart: startDate,
      rangeEnd: endDate,
      schedule: scheduleForRange,
      optionalRoles,
      autoFill,
    });
  }, [endDate, loadRows, optionalRoles, selectedSchedule, startDate]);

  const openSchedule = useCallback(async (schedule: HospitalitySchedule, forceMeetingsFromServer = false) => {
    const restoredOptionalRoles = schedule.optionalRoles ?? DEFAULT_OPTIONAL_ROLES;
    setSelectedSchedule(schedule);
    setTitle(schedule.title);
    setStartDate(schedule.startDate);
    setEndDate(schedule.endDate);
    setOptionalRoles(restoredOptionalRoles);
    await loadRows({
      forceMeetingsFromServer,
      rangeStart: schedule.startDate,
      rangeEnd: schedule.endDate,
      schedule,
      optionalRoles: restoredOptionalRoles,
    });
  }, [loadRows]);

  const loadInitial = useCallback(async () => {
    if (!congregationId || !canEdit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [loadedUsers, loadedSchedules, drafts] = await Promise.all([
        getActiveCongregationUsers(congregationId),
        loadSchedules(),
        namespace ? latestPlanningDraft(namespace).catch(() => []) : [],
      ]);
      setUsers(loadedUsers);
      const recent = drafts.find(draft => draft.end >= todayKey() && (!draft.scheduleId
        || loadedSchedules.some(schedule => schedule.id === draft.scheduleId && schedule.status === 'draft')));
      if (recent && !recent.scheduleId) {
        setSelectedSchedule(null);
        setStartDate(recent.start);
        setEndDate(recent.end);
        await loadRows({ forceMeetingsFromServer: true, rangeStart: recent.start, rangeEnd: recent.end });
        return;
      }
      const initialSchedule = loadedSchedules.find(schedule => schedule.id === recent?.scheduleId)
        ?? selectInitialHospitalitySchedule(loadedSchedules);
      if (initialSchedule) {
        await openSchedule(initialSchedule, Boolean(recent));
      } else {
        await loadRows();
      }
    } catch (requestError) {
      setError(formatFirestoreError(requestError));
    } finally {
      setLoading(false);
    }
  }, [canEdit, congregationId, namespace, loadRows, loadSchedules, openSchedule]);

  useEffect(() => {
    const scope = canEdit && congregationId ? congregationId : 'unavailable';
    if (loadedScopeRef.current === scope) return;
    loadedScopeRef.current = scope;
    void loadInitial();
  }, [canEdit, congregationId, loadInitial]);

  const updateSelections = (next: HospitalityPlanningRow[], nextTitle = title, nextOptions = optionalRoles) => {
    const loaded = loadedDraft.current;
    if (!loaded || !canEdit || isPublishedView) return;
    setRows(next);
    const savedAt = Date.now();
    void writePlanningDraft(loaded.key, { ...loaded.location, edits: selectionEdits(loaded.base, next),
      baseTitle: loaded.baseTitle, baseOptions: loaded.baseOptions, title: nextTitle, optionalRoles: nextOptions, savedAt }).then(() => {
      if (loadedDraft.current === loaded) setDraftNotice(t('hospitality.localSaved', { time: new Date(savedAt).toLocaleString(locale) }));
    }).catch(() => setDraftNotice(t('hospitality.localFailed')));
  };
  const setRoleUser = (rowId: string, roleKey: HospitalityRoleKey, userId?: string) => {
    updateSelections(rows.map(row => row.meetingId === rowId
      ? assignRole(row, roleKey, userId) : row));
  };

  const saveDraft = useCallback(async (): Promise<SaveDraftOutcome> => {
    if (!congregationId || !uid) throw new Error(t('dashboard.noCongregation'));
    const parsedStart = parseDateKey(startDate);
    const parsedEnd = parseDateKey(endDate);
    if (!parsedStart || !parsedEnd || parsedStart > parsedEnd) {
      throw new Error(t('hospitality.scheduleInvalidRangeMsg'));
    }
    const items = buildItemsFromRows({
      rows,
      optionalRoles,
    });
    if (items.length === 0) throw new Error(t('hospitality.scheduleRequireAssignment'));
    const editingDraft = selectedSchedule?.status === 'draft' ? selectedSchedule : undefined;
    const result = await saveHospitalityScheduleDraft({
      congregationId,
      scheduleId: editingDraft?.id,
      expectedRevision: editingDraft ? editingDraft.draftRevision : null,
      title,
      startDate,
      endDate,
      optionalRoles,
      items,
    });
    const fallbackSchedule: HospitalitySchedule = {
      ...(selectedSchedule?.id === result.scheduleId ? selectedSchedule : {
        id: result.scheduleId,
        congregationId,
        monthIds: [],
        status: 'draft' as const,
        createdBy: uid,
        createdAt: undefined as never,
        updatedAt: undefined as never,
      }),
      id: result.scheduleId,
      congregationId,
      title: title.trim(),
      startDate,
      endDate,
      totalMeetings: new Set(items.map((item) => item.meetingId)).size,
      status: 'draft',
      updatedBy: uid,
      optionalRoles,
      draftRevision: result.draftRevision,
    };
    if (loadedDraft.current) await writePlanningDraft(loadedDraft.current.key, null).catch(() => setDraftNotice(t('hospitality.localFailed')));
    const loadedSchedules = await loadSchedules();
    const schedule = loadedSchedules.find((item) => item.id === result.scheduleId)
      ?? fallbackSchedule;
    setSelectedSchedule(schedule);
    return { schedule, droppedItems: result.droppedItems };
  }, [congregationId, endDate, loadSchedules, optionalRoles, rows, selectedSchedule, startDate, t, title, uid]);

  /** Si otro encargado guardó antes, carga su versión y devuelve el aviso a mostrar. */
  const describeSaveError = useCallback(async (requestError: unknown): Promise<string> => {
    if (!isFirebaseErrorCode(requestError, 'aborted')) return formatFirestoreError(requestError);
    const loadedSchedules = await loadSchedules();
    const latest = loadedSchedules.find((schedule) => schedule.status === 'draft' && (
      schedule.id === selectedSchedule?.id || (schedule.startDate === startDate && schedule.endDate === endDate)
    ));
    if (latest) {
      setSelectedSchedule(latest);
      await loadRows({
        forceMeetingsFromServer: true,
        rangeStart: latest.startDate,
        rangeEnd: latest.endDate,
        schedule: latest,
        optionalRoles: latest.optionalRoles ?? optionalRoles,
      });
    }
    return t('hospitality.scheduleDraftConflict');
  }, [endDate, loadRows, loadSchedules, optionalRoles, selectedSchedule?.id, startDate, t]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const result = await saveDraft();
      await loadRows({
        forceMeetingsFromServer: true,
        rangeStart: result.schedule.startDate,
        rangeEnd: result.schedule.endDate,
        schedule: result.schedule,
        optionalRoles: result.schedule.optionalRoles ?? optionalRoles,
      });
      if (result.droppedItems.length > 0) {
        const details = result.droppedItems.map((item) => {
          const roleKey = item.roleKey as HospitalityRoleKey;
          return `${item.meetingDate} · ${t(`hospitality.roles.${roleKey}`)} · ${item.reason}`;
        }).join('\n');
        showAlert(t('hospitality.scheduleDroppedTitle'), t('hospitality.scheduleDroppedMsg', {
          count: result.droppedItems.length,
          details,
        }));
      } else {
        showAlert(t('hospitality.scheduleDraftSavedTitle'), t('hospitality.scheduleDraftSavedMsg'));
      }
    } catch (requestError) {
      showAlert(t('hospitality.scheduleSaveFailed'), await describeSaveError(requestError));
    } finally {
      setSaving(false);
    }
  }, [describeSaveError, loadRows, optionalRoles, saveDraft, t]);

  const planningMonths = useMemo(() => loadedPeriod && !isPublishedView
    && loadedPeriod.start === startDate && loadedPeriod.end === endDate
    ? buildPlanningMonths({ startDate, endDate, midweekDay, weekendDay, today: todayKey(), meetings: loadedPeriod.meetings })
    : [], [endDate, isPublishedView, loadedPeriod, midweekDay, startDate, weekendDay]);
  // Se pregunta sola cuando un mes no tiene reuniones; si no, solo cuando la persona abre el panel.
  const monthsPanelVisible = canPublish && planningMonths.length > 0
    && (monthsPanel === 'open' || (monthsPanel === 'auto' && hasEmptyMonth(planningMonths)));

  const reviewMonths = useCallback(async () => {
    await loadCurrentRange();
    setMonthsPanel('open');
  }, [loadCurrentRange]);

  /** Crea solo los meses elegidos y deja el periodo de trabajo en los meses que tienen reuniones. */
  const createMonths = useCallback(async (months: PlanningMonth[]) => {
    if (!congregationId || !months.length) return;
    setGeneratingMeetings(true);
    try {
      const result = await ensurePlanningMeetings({
        congregationId,
        startDate: months[0].startDate,
        endDate: months[months.length - 1].endDate,
        midweekDay,
        weekendDay,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      const schedule = selectedSchedule?.startDate === startDate && selectedSchedule.endDate === endDate
        ? selectedSchedule : null;
      const range = schedule
        ? { startDate, endDate }
        : rangeAfterCreating(planningMonths, months.map((month) => month.id)) ?? { startDate, endDate };
      setSelectedSchedule(schedule);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
      setMonthsPanel('auto');
      await loadRows({
        forceMeetingsFromServer: true,
        rangeStart: range.startDate,
        rangeEnd: range.endDate,
        schedule,
        optionalRoles,
        autoFill: true,
      });
      const created = result.createdMidweek + result.createdWeekend;
      const names = months.map((month) => planningMonthLabel(month.id, locale)).join(', ');
      showAlert(
        t(created > 0 ? 'hospitality.scheduleGeneratedTitle' : 'hospitality.scheduleAlreadyExistTitle'),
        [
          created > 0 ? t('hospitality.scheduleGeneratedMsg', { count: created, months: names }) : '',
          result.existing > 0 ? t('hospitality.scheduleExistingMsg', { count: result.existing }) : '',
        ].filter(Boolean).join(' ')
      );
    } catch (requestError) {
      showAlert(t('hospitality.scheduleGenerateFailed'), formatFirestoreError(requestError));
    } finally {
      setGeneratingMeetings(false);
    }
  }, [congregationId, endDate, loadRows, locale, midweekDay, optionalRoles, planningMonths, selectedSchedule, startDate, t, weekendDay]);

  const publishNow = useCallback(async () => {
    if (!congregationId || !uid) return;
    setPublishing(true);
    try {
      const draftResult = await saveDraft();
      if (draftResult.droppedItems.length > 0) {
        const details = draftResult.droppedItems.map((item) => {
          const roleKey = item.roleKey as HospitalityRoleKey;
          return `${item.meetingDate} · ${t(`hospitality.roles.${roleKey}`)} · ${item.reason}`;
        }).join('\n');
        showAlert(t('hospitality.scheduleDroppedTitle'), t('hospitality.scheduleDroppedMsg', {
          count: draftResult.droppedItems.length,
          details,
        }));
        return;
      }
      const { schedule } = draftResult;
      const result = await publishHospitalitySchedule({
        congregationId,
        scheduleId: schedule.id,
        actorUid: uid,
        startDate: schedule.startDate,
        endDate: schedule.endDate,
        syncMeetings: true,
      });
      const publishedSchedule = { ...schedule, status: 'published' as const };
      setSelectedSchedule(publishedSchedule);
      await loadSchedules();
      await loadRows({
        forceMeetingsFromServer: true,
        rangeStart: schedule.startDate,
        rangeEnd: schedule.endDate,
        schedule: publishedSchedule,
        optionalRoles: schedule.optionalRoles ?? optionalRoles,
      });
      showAlert(t('hospitality.schedulePublishedTitle'), t(
        result.missingMeetings > 0
          ? 'hospitality.schedulePublishedMissingMsg'
          : 'hospitality.schedulePublishedMsg',
        { synced: result.syncedMeetings, missing: result.missingMeetings }
      ));
    } catch (requestError) {
      showAlert(t('hospitality.schedulePublishFailed'), await describeSaveError(requestError));
    } finally {
      setPublishing(false);
    }
  }, [congregationId, describeSaveError, loadRows, loadSchedules, optionalRoles, saveDraft, t, uid]);

  const rowProgress = useCallback((row: HospitalityPlanningRow) => {
    const roles = rolesForMeetingType(row.meetingType, optionalRoles);
    return { assigned: roles.filter((role) => Boolean(row.assignments[role])).length, total: roles.length };
  }, [optionalRoles]);

  const completeMeetings = useMemo(
    () => rows.filter((row) => { const progress = rowProgress(row); return progress.total > 0 && progress.assigned === progress.total; }).length,
    [rowProgress, rows]
  );
  const missingAssignments = useMemo(
    () => rows.reduce((total, row) => { const progress = rowProgress(row); return total + progress.total - progress.assigned; }, 0),
    [rowProgress, rows]
  );
  // Motivo verificable de cada puesto vacio; se recalcula solo cuando cambian sus entradas.
  const vacancies = useMemo(() => isPublishedView ? [] : explainHospitalityVacancies({
    rows, users, outgoing: outgoingByDate, history,
    roleKeysFor: row => rolesForMeetingType(row.meetingType, optionalRoles),
  }), [history, isPublishedView, optionalRoles, outgoingByDate, rows, users]);
  // Motivo de cada persona que propuso el planificador; lo elegido a mano no lleva explicacion.
  const choices = useMemo(() => isPublishedView ? null : explainAutomaticChoices({
    rows, users, outgoing: outgoingByDate, history,
    roleKeysFor: row => rolesForMeetingType(row.meetingType, optionalRoles),
  }), [history, isPublishedView, optionalRoles, outgoingByDate, rows, users]);
  const choiceReason = useCallback((row: HospitalityPlanningRow, roleKey: HospitalityRoleKey): string | undefined => {
    const choice = choices?.get(choiceKey(row.meetingId, roleKey));
    return choice && t(`hospitality.choiceReasons.${choice.reason}`);
  }, [choices, t]);
  const choiceDetail = useCallback((row: HospitalityPlanningRow, roleKey: HospitalityRoleKey): string | undefined => {
    const choice = choices?.get(choiceKey(row.meetingId, roleKey));
    return choice && t('hospitality.choiceDetail', {
      reason: t(`hospitality.choiceDetails.${choice.reason}`),
      month: choice.monthlyCount,
      candidates: choice.candidateCount,
    });
  }, [choices, t]);
  const windowValidation = useMemo(() => {
    const parsedStart = parseDateKey(startDate);
    const parsedEnd = parseDateKey(endDate);
    if (!parsedStart || !parsedEnd) {
      return { ok: false, errors: [t('hospitality.scheduleInvalidRangeMsg')] };
    }
    const result = validatePlanningWindow({
      startDate: parsedStart,
      endDate: parsedEnd,
      module: 'hospitalityMicrophones',
    });
    return { ok: result.ok, errors: result.errors };
  }, [endDate, startDate, t]);

  const canPublishSchedule = canPublish
    && rows.length > 0
    && missingAssignments === 0
    && !isPublishedView
    && windowValidation.ok;

  const requestPublish = useCallback(async () => {
    if (!canPublishSchedule) return;
    const confirmed = await confirmAlert({
      title: t('hospitality.publishConfirmTitle'),
      message: t('hospitality.publishConfirmMessage'),
      confirmLabel: t('hospitality.schedulePublish'),
      cancelLabel: t('common.cancel'),
    });
    if (!confirmed) return;
    await publishNow();
  }, [canPublishSchedule, publishNow, t]);

  const automaticCount = useMemo(
    () => isPublishedView ? 0 : countAutomatic(rows, row => rolesForMeetingType(row.meetingType, optionalRoles)),
    [isPublishedView, optionalRoles, rows]
  );

  const redoAutomatic = async () => {
    const loaded = loadedDraft.current;
    if (!loaded || !canEdit || isPublishedView || automaticCount === 0) return;
    const confirmed = await confirmAlert({
      title: t('hospitality.redoAutomaticConfirmTitle'),
      message: t('hospitality.redoAutomaticConfirmMsg', { count: automaticCount }),
      confirmLabel: t('hospitality.redoAutomaticConfirmAction'),
      cancelLabel: t('common.cancel'),
    });
    if (!confirmed || loadedDraft.current !== loaded) return;
    const { location, base, baseTitle, baseOptions } = loaded;
    await loadRows({
      forceMeetingsFromServer: true,
      rangeStart: location.start,
      rangeEnd: location.end,
      schedule: selectedSchedule?.startDate === location.start && selectedSchedule.endDate === location.end
        ? selectedSchedule : null,
      optionalRoles,
      redoFrom: { ...location, baseTitle, baseOptions, title, optionalRoles, edits: selectionEdits(base, rows), savedAt: Date.now() },
    });
  };

  const pickerRow = pickerTarget ? rows.find((row) => row.meetingId === pickerTarget.rowId) : undefined;
  const pickerSelectedUserId = pickerRow && pickerTarget ? pickerRow.assignments[pickerTarget.roleKey] : undefined;
  const pickerDisabledReasons = useMemo(() => {
    if (!pickerRow || !pickerTarget) return {} as Record<string, string>;
    const reasons: Record<string, string> = {};
    Object.entries(pickerRow.assignments).forEach(([role, userId]) => {
      if (userId && role !== pickerTarget.roleKey && userId !== pickerSelectedUserId) {
        reasons[userId] = t('hospitality.conflictSameMeeting');
      }
    });
    for (const user of users) {
      if (unavailableForRole(pickerRow, pickerTarget.roleKey, user.uid)) reasons[user.uid] = t('hospitality.conflictSameMeeting');
      if (pickerTarget.roleKey.startsWith('microphone') && pickerRow.program?.readers.has(user.uid)) {
        reasons[user.uid] = t('hospitality.readerBusy');
      }
      if (pickerTarget.roleKey.startsWith('attendant') && pickerRow.program?.opening.has(user.uid)) {
        reasons[user.uid] = t('hospitality.openingBusy');
      }
      const month = pickerRow.meetingDate.slice(0, 7);
      if (user.participation?.once && user.uid !== pickerSelectedUserId && rows.some(row => Object.values(row.assignments).includes(user.uid))) {
        reasons[user.uid] = t('hospitality.once');
      }
      if (user.participation && user.uid !== pickerSelectedUserId && rows.reduce((total, row) =>
        total + (row.meetingDate.startsWith(month) ? Object.values(row.assignments).filter(uid => uid === user.uid).length : 0), history.filter(entry => !entry.talk && entry.uid === user.uid && entry.date.startsWith(month)).length)
        >= user.participation.monthlyLimit) reasons[user.uid] = t('hospitality.monthlyLimit');
    }
    if (pickerRow.meetingType === 'weekend') {
      outgoingByDate[pickerRow.meetingDate]?.forEach((userId) => {
        if (userId !== pickerSelectedUserId) reasons[userId] = t('hospitality.substituteOutgoingSpeaker');
      });
    }
    pickerRow.unavailable?.forEach((userId) => { reasons[userId] = t('unavailability.conflict'); });
    return reasons;
  }, [history, outgoingByDate, pickerRow, pickerSelectedUserId, pickerTarget, rows, users, t]);

  const cellConflict = useCallback((row: HospitalityPlanningRow, roleKey: HospitalityRoleKey): string | undefined => {
    const userId = row.assignments[roleKey];
    if (!userId) return undefined;
    if (row.unavailable?.has(userId)) return t('unavailability.conflict');
    const duplicated = Object.entries(row.assignments).some(([otherRole, otherUserId]) =>
      otherRole !== roleKey && otherUserId === userId
    );
    if (duplicated || unavailableForRole(row, roleKey, userId)) return t('hospitality.conflictSameMeeting');
    if (row.meetingType === 'weekend' && outgoingByDate[row.meetingDate]?.has(userId)) {
      return t('hospitality.substituteOutgoingSpeaker');
    }
    return undefined;
  }, [outgoingByDate, t]);

  const confirmSubstitution = useCallback(async (row: HospitalityPlanningRow, roleKey: HospitalityRoleKey, nextUser: ActiveCongregationUser) => {
    if (!congregationId || !selectedSchedule) return;
    if (row.meetingDate < selectedSchedule.startDate || row.meetingDate > selectedSchedule.endDate) {
      showAlert(t('hospitality.substituteFailed'), t('hospitality.substituteDateOutsideSchedule'));
      return;
    }
    const itemId = row.assignmentItemIds[roleKey];
    const currentUserId = row.assignments[roleKey];
    const confirmed = await confirmAlert({
      title: t('hospitality.substituteConfirmTitle'),
      message: t('hospitality.substituteConfirmMsg', {
        current: currentUserId ? usersById.get(currentUserId)?.displayName ?? t('hospitality.scheduleUnassigned') : t('hospitality.scheduleUnassigned'),
        next: nextUser.displayName,
        role: t(`hospitality.roles.${roleKey}`),
        date: row.meetingDate,
      }),
      confirmLabel: t('hospitality.substituteConfirmAction'),
      cancelLabel: t('common.cancel'),
    });
    if (!confirmed) return;
    setSubstituting(true);
    try {
      if (publishedAssignmentAction(row, roleKey) === 'substitute' && itemId) {
        await substituteHospitalityAssignment({ congregationId, scheduleId: selectedSchedule.id, itemId, newUserId: nextUser.uid });
      } else {
        await assignPublishedHospitalityAssignment({
          congregationId, scheduleId: selectedSchedule.id, meetingId: row.meetingId,
          meetingDate: row.meetingDate, meetingType: row.meetingType, roleKey, newUserId: nextUser.uid,
        });
      }
      await loadRows({
        forceMeetingsFromServer: true,
        rangeStart: selectedSchedule.startDate,
        rangeEnd: selectedSchedule.endDate,
        schedule: selectedSchedule,
        optionalRoles,
      });
      showAlert(t('hospitality.substituteSuccessTitle'), t('hospitality.substituteSuccessMsg'));
    } catch (requestError) {
      showAlert(t('hospitality.substituteFailed'), formatFirestoreError(requestError));
    } finally {
      setSubstituting(false);
    }
  }, [congregationId, loadRows, optionalRoles, selectedSchedule, t, usersById]);

  const selectPickerUser = (user?: ActiveCongregationUser) => {
    if (!pickerRow || !pickerTarget) return;
    if (user && pickerDisabledReasons[user.uid]) return;
    setPickerTarget(null);
    // Elegir a mano a la misma persona que propuso el planificador la deja fija.
    const confirmsAutomatic = Boolean(user && pickerRow.automatic?.[pickerTarget.roleKey]) && !isPublishedView;
    if (user?.uid === pickerSelectedUserId && !confirmsAutomatic) return;
    if (isPublishedView) {
      if (user) void confirmSubstitution(pickerRow, pickerTarget.roleKey, user);
      return;
    }
    setRoleUser(pickerRow.meetingId, pickerTarget.roleKey, user?.uid);
  };

  const handleArchiveSchedule = useCallback(async (schedule: HospitalitySchedule) => {
    if (!congregationId) return;
    setArchiving(true);
    try {
      const result = await archiveHospitalitySchedule({
        congregationId,
        scheduleId: schedule.id,
      });
      const loadedSchedules = await loadSchedules();
      if (namespace) await writePlanningDraft(planningDraftKey(namespace, {
        scheduleId: schedule.id, start: schedule.startDate, end: schedule.endDate,
      }), null).catch(() => setDraftNotice(t('hospitality.localFailed')));
      if (selectedSchedule?.id === schedule.id) {
        const nextSchedule = selectInitialHospitalitySchedule(loadedSchedules);
        if (nextSchedule) {
          await openSchedule(nextSchedule);
        } else {
          setSelectedSchedule(null);
          loadedDraft.current = null;
          setDraftNotice('');
          setRows([]);
        }
      }
      showAlert(t('hospitality.scheduleArchivedTitle'), t('hospitality.scheduleArchivedMsg', {
        count: result.cancelledItems,
      }));
    } catch (requestError) {
      showAlert(t('hospitality.scheduleArchiveFailed'), formatFirestoreError(requestError));
    } finally {
      setArchiving(false);
    }
  }, [congregationId, namespace, loadSchedules, openSchedule, selectedSchedule, t]);

  return {
    auth: { canEdit, canPublish, congregationId, loadingProfile, profileError },
    state: { draftNotice, loading, saving, publishing, generatingMeetings, substituting, archiving, error, isPublishedView },
    setup: {
      title, setTitle: (value: string) => { setTitle(value); updateSelections(rows, value); }, startDate, setStartDate, endDate, setEndDate,
      midweekDay, setMidweekDay: (day: number) => { daysChosenRef.current = true; setMidweekDay(day); },
      weekendDay, setWeekendDay: (day: number) => { daysChosenRef.current = true; setWeekendDay(day); },
      optionalRoles, setOptionalRoles: (value: HospitalityOptionalRoles) => { setOptionalRoles(value); updateSelections(rows, title, value); },
    },
    schedules,
    selectedSchedule,
    months: { items: planningMonths, visible: monthsPanelVisible },
    rows,
    weekGroups: groupRowsByWeek(rows, locale),
    users,
    usersById,
    progress: { completeMeetings, totalMeetings: rows.length, missingAssignments, automaticCount, vacancies, canPublish: canPublishSchedule, windowErrors: windowValidation.errors, rowProgress },
    picker: {
      visible: Boolean(pickerTarget),
      roleKey: pickerTarget?.roleKey,
      row: pickerRow,
      selectedUserId: pickerSelectedUserId,
      disabledReasons: pickerDisabledReasons,
      open: (row: HospitalityPlanningRow, roleKey: HospitalityRoleKey) => {
        if (isPublishedView && !canPublish) return;
        setPickerTarget({ rowId: row.meetingId, roleKey });
      },
      close: () => setPickerTarget(null),
      select: selectPickerUser,
    },
    actions: {
      reload: loadInitial,
      loadRows,
      loadMeetings: () => { setMonthsPanel('auto'); return loadCurrentRange(true); },
      openSchedule,
      save: handleSave,
      publish: () => void requestPublish(),
      fillVacancies: () => {
        if (canEdit && !isPublishedView) updateSelections(markAutomatic(rows, fillHospitalityVacancies(rows, users, optionalRoles, outgoingByDate, history)));
      },
      redoAutomatic: () => void redoAutomatic(),
      reviewMonths,
      createMonths,
      dismissMonths: () => setMonthsPanel('closed'),
      archiveSchedule: (schedule: HospitalitySchedule) => void handleArchiveSchedule(schedule),
    },
    helpers: { compactDate: (dateKey: string) => compactDate(dateKey, locale), cellConflict, choiceReason, choiceDetail },
    t,
  };
}
