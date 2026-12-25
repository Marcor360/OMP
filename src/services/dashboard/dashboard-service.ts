import { Timestamp } from 'firebase/firestore';

import { Assignment } from '@/src/types/assignment';
import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import {
  getDashboardSummary,
  getEmptyDashboardMetrics,
} from '@/src/services/repositories/dashboard-summary-repository';
import { DashboardMetrics, DashboardSummary } from '@/src/types/dashboard';
import { Meeting } from '@/src/types/meeting';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import {
  type AssignmentQueryOptions,
  getAssignments as getPanelAssignments,
} from '@/src/modules/assignments/services/assignments.service';
import { Assignment as PanelAssignment } from '@/src/modules/assignments/types/assignment.types';
import { sortAssignments } from '@/src/modules/assignments/utils/assignment-filters';
import { getAllUsers } from '@/src/services/users/users-service';
import { translateActive } from '@/src/i18n/translate';
import { getMonthBounds, getMonthWithUpcomingDays } from '@/src/utils/dates/month-range';
import { createLogger } from '@/src/utils/logger';

const UPCOMING_DAYS = 7;
const MAX_PENDING_CARDS = 5;
const MAX_MEETING_CARDS = 3;
const log = createLogger('dashboard-service');

const MEETING_ASSIGNMENT_CATEGORIES = new Set(['midweek', 'weekend']);

const startOfTodayMillis = (now = Date.now()): number => {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return today.getTime();
};

const toMillis = (value: string | Timestamp | undefined): number | null => {
  if (!value) return null;

  const millis = typeof value === 'string' ? new Date(value).getTime() : value.toMillis();

  return Number.isFinite(millis) ? millis : null;
};

const endOfWeekMillis = (millis: number): number => {
  const date = new Date(millis);
  date.setHours(23, 59, 59, 999);

  const day = date.getDay();
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  date.setDate(date.getDate() + daysUntilSunday);

  return date.getTime();
};

const isMeetingPanelAssignment = (assignment: PanelAssignment): boolean =>
  Boolean(assignment.meetingId) ||
  MEETING_ASSIGNMENT_CATEGORIES.has(assignment.category);

const getPanelAssignmentExpirationMillis = (assignment: PanelAssignment): number | null => {
  const millis = toMillis(assignment.date);
  if (millis === null) return null;

  return isMeetingPanelAssignment(assignment) ? endOfWeekMillis(millis) : millis;
};

type PanelAssignmentState = 'pending' | 'completed' | 'overdue' | 'cancelled';

/** Cada asignación cae en un solo estado: así los conteos siempre suman el total. */
export const getPanelAssignmentState = (assignment: PanelAssignment, now = Date.now()): PanelAssignmentState => {
  if (assignment.status === 'completed' || assignment.status === 'cancelled') return assignment.status;
  const expiresAt = getPanelAssignmentExpirationMillis(assignment);
  if (expiresAt === null || expiresAt >= startOfTodayMillis(now)) return 'pending';
  // Nadie marca como hecha una parte del programa: al pasar la reunión, ya se cumplió.
  return assignment.sourceKey.startsWith('meeting-program:') ? 'completed' : 'overdue';
};

// Una asignacion de grupo de limpieza no tiene un assignedUsers[].userId real
// (BUG-01: assignedToUid nunca debe ser un ID de grupo), asi que pertenecer al
// grupo se resuelve aparte via cleaningGroupId, igual que ya hace
// my-cleaning-dashboard-service.ts.
const isPanelAssignmentForUser = (
  assignment: PanelAssignment,
  uid: string,
  cleaningGroupId?: string | null
): boolean =>
  assignment.assignedUsers.some((person) => person.userId === uid) ||
  (Boolean(cleaningGroupId) && assignment.cleaningGroupId === cleaningGroupId);

const toTimestamp = (value: string | undefined): Timestamp => {
  if (!value) return Timestamp.now();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? Timestamp.now() : Timestamp.fromDate(parsed);
};

const mapPanelAssignmentToDashboardCard = (assignment: PanelAssignment): Assignment => {
  const primaryAssignee = assignment.assignedUsers[0];
  const dueDate = toTimestamp(assignment.date);
  const isEffectivelyOverdue =
    (getPanelAssignmentExpirationMillis(assignment) ?? Number.POSITIVE_INFINITY) < Date.now();
  const status =
    assignment.status === 'completed' ||
    assignment.status === 'cancelled' ||
    (assignment.status === 'overdue' && isEffectivelyOverdue) ||
    assignment.status === 'in_progress'
      ? assignment.status
      : 'pending';

  return {
    id: assignment.id,
    title: assignment.title ?? assignment.notes ?? translateActive('dashboard.fallback.assignment'),
    description: assignment.notes,
    status,
    priority: 'medium',
    assignedToUid: primaryAssignee?.userId ?? assignment.cleaningGroupId ?? '',
    assignedToName: primaryAssignee?.name ?? assignment.cleaningGroupName ?? translateActive('assignments.detailSection.unassigned'),
    assignedByUid: 'system',
    assignedByName: translateActive('dashboard.fallback.system'),
    category:
      assignment.category === 'cleaning'
        ? 'cleaning'
        : assignment.category === 'hospitality'
          ? 'hospitality'
          : 'platform',
    cleaningGroupId: assignment.cleaningGroupId,
    cleaningGroupName: assignment.cleaningGroupName,
    dueDate,
    meetingId: assignment.meetingId,
    createdAt: toTimestamp(assignment.createdAt) || dueDate,
    updatedAt: toTimestamp(assignment.updatedAt) || dueDate,
  };
};

const toVisibleMeetingsRange = (baseDate = new Date()): { start: Date; end: Date } => {
  const start = new Date(baseDate);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 56);
  end.setHours(23, 59, 59, 999);

  return { start, end };
};

const fallbackMeeting = (id: string): Meeting => {
  const now = Timestamp.now();

  return {
    id,
    title: translateActive('dashboard.fallback.meeting'),
    type: 'weekend',
    meetingCategory: 'general',
    startDate: now,
    endDate: now,
    organizerUid: 'system',
    organizerName: translateActive('dashboard.fallback.system'),
    attendees: [],
    createdAt: now,
    updatedAt: now,
  };
};

const mapSummaryMeetingsToCards = (summary: DashboardSummary): Meeting[] =>
  summary.upcomingMeetings
    .filter((item) => item.publicationStatus === 'published' && (item.endDate ?? item.startDate).toMillis() >= startOfTodayMillis())
    .slice(0, MAX_MEETING_CARDS)
    .map((item, index) => ({
      ...fallbackMeeting(item.id || `summary-meeting-${index + 1}`),
      id: item.id || `summary-meeting-${index + 1}`,
      title: item.title,
      publicationStatus: item.publicationStatus,
      type: item.type ?? 'weekend',
      meetingCategory:
        item.meetingCategory ??
        (item.type === 'midweek' ? 'midweek' : item.type === 'weekend' ? 'weekend' : 'general'),
      startDate: item.startDate,
      endDate: item.endDate ?? item.startDate,
      location: item.location,
    }));

export interface DashboardData {
  metrics: Partial<DashboardMetrics>;
  recentMeetings: Meeting[];
  pendingAssignments: Assignment[];
  usedSummary: boolean;
}

const getUpcomingMeetings = (congregationId: string, today: Date, forceServer?: boolean): Promise<Meeting[]> => {
  const { start, end } = toVisibleMeetingsRange(today);
  return getMeetingsByWeek(congregationId, start, end, {
    includeMidweek: true,
    publicationStatus: 'published',
    maxItems: 40,
    forceServer,
  });
};

const getPersonalAssignments = async (options: AssignmentQueryOptions): Promise<PanelAssignment[]> =>
  (await getPanelAssignments(options))
    .filter((assignment) => isPanelAssignmentForUser(assignment, options.uid, options.cleaningGroupId));

/** Los totales son del mes en curso, igual que la pantalla de Asignaciones. */
const countPersonalAssignments = (assignments: PanelAssignment[], today: Date) => {
  const { startDate, endDate } = getMonthBounds(today);
  const states = assignments
    .filter(({ date }) => new Date(date) >= startDate && new Date(date) <= endDate)
    .map((assignment) => getPanelAssignmentState(assignment))
    .filter((state) => state !== 'cancelled');
  const count = (expected: PanelAssignmentState) => states.filter((state) => state === expected).length;

  return {
    totalAssignments: states.length,
    pendingAssignments: count('pending'),
    completedAssignments: count('completed'),
    overdueAssignments: count('overdue'),
  };
};

/** Carga datos de dashboard minimizando lecturas masivas */
export const getDashboardData = async (params: {
  congregationId: string;
  uid: string;
  isAdmin: boolean;
  canManageAssignments: boolean;
  cleaningGroupId?: string | null;
  forceServer?: boolean;
}): Promise<DashboardData> => {
  const { congregationId, uid, isAdmin, canManageAssignments, cleaningGroupId, forceServer } = params;
  let summary: DashboardSummary | null = null;

  try {
    summary = await getDashboardSummary(congregationId, { forceServer });
  } catch (error) {
    // Si la coleccion dashboardSummary no esta permitida por reglas o no existe aun,
    // continuamos con fallback semanal para no romper la pantalla de inicio.
    const canFallbackSilently =
      isFirebaseErrorCode(error, 'permission-denied') ||
      isFirebaseErrorCode(error, 'not-found') ||
      isFirebaseErrorCode(error, 'failed-precondition');

    if (!canFallbackSilently && __DEV__) {
      log.warn('Dashboard summary read failed, using fallback weekly mode:', error);
    }
  }

  const today = new Date();
  // Quien administra asignaciones ve los totales de la congregación; los demás, los suyos.
  const useSummaryCounts = summary !== null && canManageAssignments;
  const [recentMeetings, personalAssignments, users] = await Promise.all([
    summary ? mapSummaryMeetingsToCards(summary) : getUpcomingMeetings(congregationId, today, forceServer),
    useSummaryCounts ? [] : getPersonalAssignments({
      congregationId, uid, cleaningGroupId, forceServer, bounds: getMonthWithUpcomingDays(today, UPCOMING_DAYS),
    }),
    !summary && isAdmin ? getAllUsers(congregationId, { forceServer }).catch(() => []) : [],
  ]);

  const { totalUsers, activeUsers, totalMeetings, scheduledMeetings, ...summaryCounts } =
    summary?.metrics ?? getEmptyDashboardMetrics();
  const adminMetrics = summary
    ? { totalUsers, activeUsers, totalMeetings, scheduledMeetings }
    : {
        totalUsers: users.length,
        activeUsers: users.filter((item) => item.isActive).length,
        totalMeetings: recentMeetings.length,
        scheduledMeetings: recentMeetings.length,
      };

  return {
    metrics: {
      ...(useSummaryCounts ? summaryCounts : countPersonalAssignments(personalAssignments, today)),
      ...(isAdmin ? adminMetrics : {}),
    },
    recentMeetings: recentMeetings.slice(0, MAX_MEETING_CARDS),
    pendingAssignments: sortAssignments(personalAssignments)
      .filter((assignment) => getPanelAssignmentState(assignment) === 'pending')
      .slice(0, MAX_PENDING_CARDS)
      .map(mapPanelAssignmentToDashboardCard),
    usedSummary: summary !== null,
  };
};
