import { countAssignedProgramParts, countAssignments, type DashboardAssignment } from '../shared/dashboard-counts.js';

const TODAY = '2026-12-16'; // miércoles

const assignment = (overrides: Partial<DashboardAssignment>): DashboardAssignment => ({
  dateKey: TODAY, inMeeting: false, isProgramPart: false, ...overrides,
});

describe('countAssignments', () => {
  it('puts each assignment in one state so the counts add up', () => {
    const counts = countAssignments([
      assignment({ dateKey: '2026-12-01' }),
      assignment({ dateKey: '2026-12-01', status: 'completed' }),
      assignment({ dateKey: '2026-12-20' }),
      assignment({ dateKey: '2026-12-02', inMeeting: true, isProgramPart: true }),
      assignment({ dateKey: '2026-12-20', status: 'cancelled' }),
    ], TODAY);

    expect(counts).toEqual({
      totalAssignments: 4, pendingAssignments: 1, completedAssignments: 2, overdueAssignments: 1,
    });
  });

  it('keeps meeting assignments pending until the Sunday of their week', () => {
    const monday = assignment({ dateKey: '2026-12-14', inMeeting: true });
    expect(countAssignments([monday], '2026-12-20').pendingAssignments).toBe(1);
    expect(countAssignments([monday], '2026-12-21').overdueAssignments).toBe(1);
  });
});

it('counts only enabled internal parts that have a registered person', () => {
  const part = (assignmentKey: string, overrides: Record<string, unknown> = {}) => ({
    assignmentKey, title: assignmentKey, assignmentScope: 'internal',
    assignees: [{ id: 'p', assigneeType: 'registeredUser', assigneeUserId: 'u1', assigneeNameSnapshot: 'Ana' }],
    ...overrides,
  });

  expect(countAssignedProgramParts({
    type: 'weekend',
    sections: [
      { sectionKey: 'watchtower', title: 'Atalaya', isEnabled: true, assignments: [
        part('conductor'), part('reader', { assignees: [] }), part('notice', { assignmentScope: 'informational' }),
      ] },
      { sectionKey: 'extra', title: 'Extra', isEnabled: false, assignments: [part('hidden')] },
    ],
  })).toBe(1);
});
