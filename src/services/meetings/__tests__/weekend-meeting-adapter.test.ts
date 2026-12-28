import { createDefaultSectionsForMeetingType, normalizeMeetingSections } from '@/src/types/meeting/program';

import {
  buildWeekendSectionsFromSessions,
  createEmptyWeekendMeetingSession,
  extractWeekendSessionsFromSections,
  withOtherWeekendSections,
} from '../weekend-meeting-adapter';

jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));

describe('weekend sections', () => {
  it('keeps the published microphones and attendants when saving the talk and the Watchtower', () => {
    const [talk, watchtower] = createDefaultSectionsForMeetingType('weekend');
    const hospitality = { ...talk, sectionKey: 'hospitalityMicrophones', title: 'Micrófonos, Acomodadores y Lectores' };
    const stored = [hospitality, talk, watchtower];
    const saved = withOtherWeekendSections(
      buildWeekendSectionsFromSessions({ sessions: extractWeekendSessionsFromSections(stored) }), stored);
    expect(saved.map(({ sectionKey, order }) => [sectionKey, order]))
      .toEqual([['publicTalk', 0], ['weekendAssignments', 1], ['hospitalityMicrophones', 2]]);
  });

  it('recovers section details that older saves lost', () => {
    const [stored] = normalizeMeetingSections(
      [{ sectionKey: 'publicTalk__2', title: 'Discurso', order: 0, isEnabled: true, assignments: [] }], 'weekend');
    const template = createDefaultSectionsForMeetingType('weekend')[0];
    expect(stored).toMatchObject({ sectionType: 'predefined', colorToken: template.colorToken, isRequired: template.isRequired });
  });

  it.each(['Asignacion 1', 'Titulo del discurso'])('shows the placeholder "%s" as an empty topic', (placeholder) => {
    const session = createEmptyWeekendMeetingSession(0);
    session.publicTalk.discourseTitle = placeholder;
    session.watchtowerStudy.theme = placeholder;
    const [loaded] = extractWeekendSessionsFromSections(buildWeekendSectionsFromSessions({ sessions: [session] }));
    expect([loaded.publicTalk.discourseTitle, loaded.watchtowerStudy.theme]).toEqual(['', '']);
  });
});
