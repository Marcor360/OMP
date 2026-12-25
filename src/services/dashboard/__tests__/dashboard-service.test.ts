import { Timestamp } from 'firebase/firestore';

import { getAssignments } from '@/src/modules/assignments/services/assignments.service';
import type { Assignment } from '@/src/modules/assignments/types/assignment.types';
import { getDashboardSummary } from '@/src/services/repositories/dashboard-summary-repository';
import type { DashboardSummary } from '@/src/types/dashboard';
import { getDashboardData } from '../dashboard-service';

jest.mock('firebase/firestore', () => ({
  Timestamp: class Timestamp {
    private readonly date: Date;
    constructor(date: Date) { this.date = date; }
    static fromDate(date: Date) { return new Timestamp(date); }
    static now() { return new Timestamp(new Date()); }
    toDate() { return this.date; }
    toMillis() { return this.date.getTime(); }
  },
}));
jest.mock('@/src/modules/assignments/services/assignments.service', () => ({ getAssignments: jest.fn() }));
jest.mock('@/src/services/meetings/meetings-service', () => ({ getMeetingsByWeek: jest.fn(async () => []) }));
jest.mock('@/src/services/users/users-service', () => ({ getAllUsers: jest.fn(async () => []) }));
jest.mock('@/src/services/repositories/dashboard-summary-repository', () => ({
  getDashboardSummary: jest.fn(),
  getEmptyDashboardMetrics: () => ({
    totalUsers: 0, activeUsers: 0, totalMeetings: 0, scheduledMeetings: 0,
    totalAssignments: 0, pendingAssignments: 0, completedAssignments: 0, overdueAssignments: 0,
  }),
}));

const own = jest.mocked(getAssignments);
const metrics = {
  totalUsers: 90, activeUsers: 80, totalMeetings: 8, scheduledMeetings: 8,
  totalAssignments: 40, pendingAssignments: 20, completedAssignments: 15, overdueAssignments: 5,
};
const summaryMeeting = (id: string, publicationStatus: 'published' | 'awaiting_assignments', day: number) => ({
  id, title: id, publicationStatus, type: 'weekend', meetingCategory: 'weekend',
  startDate: Timestamp.fromDate(new Date(2026, 11, day)), endDate: Timestamp.fromDate(new Date(2026, 11, day)),
});
const assignment = (id: string, date: Date, overrides: Partial<Assignment> = {}): Assignment => ({
  id, source: 'congregation', sourceKey: `congregation:${id}`, congregationId: 'c1', category: 'cleaning', subType: null,
  meetingType: null, date: date.toISOString(), assignedUsers: [{ userId: 'u1', name: 'Persona' }], status: 'pending',
  title: id, ...overrides,
} as Assignment);
const load = (canManageAssignments: boolean) =>
  getDashboardData({ congregationId: 'c1', uid: 'u1', isAdmin: canManageAssignments, canManageAssignments });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 10) });
  jest.mocked(getDashboardSummary).mockResolvedValue({
    congregationId: 'c1', metrics,
    upcomingMeetings: [
      summaryMeeting('past', 'published', 5), summaryMeeting('draft', 'awaiting_assignments', 30), summaryMeeting('next', 'published', 31),
    ],
  } as unknown as DashboardSummary);
  own.mockResolvedValue([
    assignment('part-done', new Date(2026, 11, 5), { sourceKey: 'meeting-program:m:reader', meetingId: 'm', category: 'weekend' }),
    assignment('late', new Date(2026, 11, 6)),
    assignment('soon', new Date(2026, 11, 30)),
    assignment('cancelled', new Date(2026, 11, 30), { status: 'cancelled' }),
    assignment('january', new Date(2027, 0, 2)),
    assignment('someone-else', new Date(2026, 11, 30), { assignedUsers: [{ userId: 'u2', name: 'Otra' }] }),
  ]);
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

it('shows a member only their own month, with counts that add up', async () => {
  const data = await load(false);

  expect(data.metrics).toEqual({
    totalAssignments: 3, pendingAssignments: 1, completedAssignments: 1, overdueAssignments: 1,
  });
  expect(data.pendingAssignments.map(({ id }) => id)).toEqual(['soon', 'january']);
});

it('hides drafts and past meetings left in an old summary', async () => {
  expect((await load(false)).recentMeetings.map(({ id }) => id)).toEqual(['next']);
});

it('gives whoever manages assignments the congregation totals and their own reminders', async () => {
  const data = await load(true);
  expect(data.metrics).toEqual(metrics);
  expect(data.pendingAssignments.map(({ id }) => id)).toEqual(['soon', 'january']);
});
