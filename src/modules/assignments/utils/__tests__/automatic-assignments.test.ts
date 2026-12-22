import type { HospitalityPlanningRow } from '../../hooks/useHospitalityScheduleBuilder';
import { assignRole, clearAutomatic, countAutomatic, markAutomatic } from '../automatic-assignments';
import { restoreSelections, selectionEdits } from '../hospitality-local-draft';

jest.mock('@react-native-async-storage/async-storage', () => ({}));

const row = (assignments: HospitalityPlanningRow['assignments'], extra: Partial<HospitalityPlanningRow> = {}): HospitalityPlanningRow => ({
  meetingId: 'm', meetingTitle: 'Reunión', meetingDate: '2027-01-03', meetingType: 'weekend',
  assignments, assignmentItemIds: {}, ...extra,
});

describe('automatic assignments', () => {
  it('marks only what the planner filled and frees only that', () => {
    const before = [row({ microphoneOne: 'manual', microphoneTwo: undefined, audioVideo: undefined })];
    const planned = markAutomatic(before, [row({ microphoneOne: 'manual', microphoneTwo: 'auto', audioVideo: undefined })]);

    expect(planned[0].automatic).toEqual({ microphoneTwo: true });
    expect(countAutomatic(planned, () => ['microphoneOne', 'microphoneTwo'])).toBe(1);
    expect(clearAutomatic(planned)[0]).toMatchObject({
      assignments: { microphoneOne: 'manual', microphoneTwo: undefined }, automatic: {},
    });
  });

  it('treats a position as manual once a person picks someone, even the same one', () => {
    const planned = row({ microphoneOne: 'auto' }, { automatic: { microphoneOne: true } });
    expect(clearAutomatic([assignRole(planned, 'microphoneOne', 'auto')])[0].assignments.microphoneOne).toBe('auto');
  });

  it('gives the position back to whoever the meeting program already names', () => {
    const planned = row({ chairman: 'auto' }, { automatic: { chairman: true }, meetingSelections: { chairman: 'program' } });
    expect(clearAutomatic([planned])[0]).toMatchObject({ assignments: { chairman: 'program' }, automatic: {} });
  });

  it('keeps the origin of each pick in the local draft', () => {
    const base = [row({ microphoneOne: 'saved', microphoneTwo: undefined, audioVideo: undefined }, { automatic: { microphoneOne: true } })];
    const edited = [row({ microphoneOne: 'saved', microphoneTwo: 'auto', audioVideo: 'manual' }, { automatic: { microphoneTwo: true } })];

    const restored = restoreSelections(base, JSON.parse(JSON.stringify(selectionEdits(base, edited))));

    expect(restored.conflicts).toBe(0);
    expect(restored.rows[0].assignments).toEqual(edited[0].assignments);
    expect(restored.rows[0].automatic).toEqual({ microphoneTwo: true });
  });

  it('treats drafts saved before the mark existed as manual', () => {
    const restored = restoreSelections([row({ audioVideo: undefined })], [{ meeting: 'm', role: 'audioVideo', before: null, after: 'someone' }]);
    expect(clearAutomatic(restored.rows)[0].assignments.audioVideo).toBe('someone');
  });
});
