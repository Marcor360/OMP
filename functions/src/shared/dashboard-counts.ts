import { normalizeMeetingSectionsFromDoc } from '../modules/meetings/meeting-sections.js';
import { addDaysToDateKey, planningWeekStart } from './planning-meetings.js';

export type DashboardAssignment = {
  /** Día en que toca, YYYY-MM-DD. */
  dateKey: string;
  status?: unknown;
  /** Las de una reunión siguen pendientes hasta el domingo de su semana. */
  inMeeting: boolean;
  /** Parte del programa: nadie la marca como hecha, se cumple al pasar la reunión. */
  isProgramPart: boolean;
};

export type AssignmentCounts = {
  totalAssignments: number;
  pendingAssignments: number;
  completedAssignments: number;
  overdueAssignments: number;
};

type AssignmentState = 'pending' | 'completed' | 'overdue' | 'cancelled';

/** Mismo criterio que getPanelAssignmentState() en src/services/dashboard/dashboard-service.ts. */
const assignmentState = (assignment: DashboardAssignment, today: string): AssignmentState => {
  if (assignment.status === 'completed' || assignment.status === 'cancelled') return assignment.status;
  const lastDay = assignment.inMeeting
    ? addDaysToDateKey(planningWeekStart(assignment.dateKey), 6)
    : assignment.dateKey;
  if (lastDay >= today) return 'pending';
  return assignment.isProgramPart ? 'completed' : 'overdue';
};

/** Cada asignación cae en un solo estado: los conteos siempre suman el total. */
export const countAssignments = (assignments: DashboardAssignment[], today: string): AssignmentCounts => {
  const states = assignments
    .map((assignment) => assignmentState(assignment, today))
    .filter((state) => state !== 'cancelled');
  const count = (expected: AssignmentState) => states.filter((state) => state === expected).length;

  return {
    totalAssignments: states.length,
    pendingAssignments: count('pending'),
    completedAssignments: count('completed'),
    overdueAssignments: count('overdue'),
  };
};

/** Partes del programa con al menos una persona de la congregación. */
export const countAssignedProgramParts = (meeting: Record<string, unknown>): number =>
  normalizeMeetingSectionsFromDoc(meeting)
    .filter((section) => section.isEnabled)
    .flatMap((section) => section.assignments)
    .filter((assignment) => assignment.assignmentScope === 'internal'
      && assignment.assignees.some((assignee) => assignee.assigneeType === 'registeredUser' && assignee.assigneeUserId))
    .length;
