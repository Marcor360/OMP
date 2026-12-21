import { summarizePlanningHealth, type PlanningHealthMeeting } from '../modules/meetings/planning-health.js';

const assignment = (key: string, userId?: string, scope: 'internal' | 'informational' = 'internal') => ({
  assignmentKey: key,
  assignmentScope: scope,
  assignees: userId ? [{ id: `${key}-1`, assigneeType: 'registeredUser', assigneeUserId: userId }] : [],
});

const meeting = (overrides: Partial<PlanningHealthMeeting>): PlanningHealthMeeting => ({
  weekStartDate: '2027-01-04',
  meetingCategory: 'weekend',
  publicationStatus: 'published',
  sections: [],
  ...overrides,
});

describe('summarizePlanningHealth', () => {
  it('counts only empty internal slots in enabled sections of active meetings', () => {
    const result = summarizePlanningHealth({
      hospitalityDrafts: 0,
      outgoingTalks: [],
      meetings: [
        meeting({
          sections: [
            { sectionKey: 'a', assignments: [assignment('reader'), assignment('song', undefined, 'informational'), assignment('chair', 'u1')] },
            { sectionKey: 'off', isEnabled: false, assignments: [assignment('hidden')] },
          ],
        }),
        meeting({ status: 'cancelled', sections: [{ sectionKey: 'b', assignments: [assignment('ignored')] }] }),
        meeting({ sections: [{ sectionKey: 'c', assignments: [assignment('one'), assignment('two')] }] }),
      ],
    });

    expect(result.emptySlots).toBe(3);
    expect(result.meetingsWithEmptySlots).toBe(2);
  });

  it('counts unpublished meetings and hospitality drafts as pending drafts', () => {
    const result = summarizePlanningHealth({
      hospitalityDrafts: 2,
      outgoingTalks: [],
      meetings: [meeting({ publicationStatus: 'draft' }), meeting({ publicationStatus: 'awaiting_assignments' }), meeting({})],
    });

    expect(result.pendingDrafts).toEqual({ meetings: 2, hospitality: 2 });
  });

  it('flags an outgoing talk against any weekend assignment of that week, chairman included', () => {
    const result = summarizePlanningHealth({
      hospitalityDrafts: 0,
      meetings: [
        meeting({ chairmanUserId: 'chair' }),
        meeting({ sections: [{ sectionKey: 'w', assignments: [assignment('reader', 'reader')] }] }),
        meeting({ meetingCategory: 'midweek', sections: [{ sectionKey: 'm', assignments: [assignment('part', 'midweek-only')] }] }),
        meeting({ weekStartDate: '2027-01-11', chairmanUserId: 'next-week' }),
      ],
      outgoingTalks: [
        { speakerUserId: 'chair', weekStartDate: '2027-01-04' },
        { speakerUserId: 'reader', weekStartDate: '2027-01-04' },
        { speakerUserId: 'midweek-only', weekStartDate: '2027-01-04' },
        { speakerUserId: 'next-week', weekStartDate: '2027-01-04' },
        { speakerUserId: 'free', weekStartDate: '2027-01-04' },
      ],
    });

    expect(result.conflicts).toBe(2);
  });
});
