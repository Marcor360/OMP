import { UNSET_TALK_TITLE } from '@/functions/src/shared/meeting-program-templates';
import {
  buildWeekendSectionsFromSessions,
  extractWeekendSessionsFromSections,
  type WeekendMeetingSessionDraft,
} from '@/src/services/meetings/weekend-meeting-adapter';
import { buildMeetingProgramFromMeeting } from '@/src/services/meetings/meeting-program-utils';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import type { Meeting } from '@/src/types/meeting';
import type { MeetingProgramSection } from '@/src/types/meeting/program';

export type PublicTalk = WeekendMeetingSessionDraft['publicTalk'];

/** Discursos públicos guardados en la reunión, uno por sesión. Sin tema, el título queda vacío. */
export const getMeetingTalks = (meeting: Meeting): PublicTalk[] =>
  extractWeekendSessionsFromSections(buildMeetingProgramFromMeeting(meeting)).map(({ publicTalk }) => ({
    ...publicTalk,
    discourseTitle: publicTalk.discourseTitle === UNSET_TALK_TITLE ? '' : publicTalk.discourseTitle,
  }));

/** Aplica un discurso ya armado a su sección guardada: solo cambian el tema y el discursante. */
const mergeTalkSection = (stored: MeetingProgramSection, talk: MeetingProgramSection): MeetingProgramSection => {
  const [topic, speaker] = talk.assignments;
  const storedKeys = new Set(stored.assignments.map(({ assignmentKey }) => assignmentKey));
  return {
    ...stored,
    assignments: [
      ...stored.assignments.map((assignment) => {
        if (assignment.assignmentKey === topic.assignmentKey) return { ...assignment, title: topic.title };
        if (assignment.assignmentKey !== speaker.assignmentKey) return assignment;
        return { ...assignment, assignmentScope: speaker.assignmentScope, assignees: speaker.assignees };
      }),
      ...talk.assignments.filter(({ assignmentKey }) => !storedKeys.has(assignmentKey)),
    ],
  };
};

/** Programa completo de la reunión en el que solo cambian los discursos públicos. */
export const buildSectionsWithTalks = (
  meeting: Meeting,
  talks: PublicTalk[],
  activeUsers: ActiveCongregationUser[]
): MeetingProgramSection[] => {
  const stored = buildMeetingProgramFromMeeting(meeting);
  const program = extractWeekendSessionsFromSections(stored).reduce((sections, session, index) => {
    const edited = talks[index];
    if (!edited) return sections;
    const publicTalk = {
      ...session.publicTalk,
      // El servidor sustituye un título vacío por "Asignacion 1".
      discourseTitle: edited.discourseTitle.trim() || UNSET_TALK_TITLE,
      speaker: edited.speaker,
    };
    const [talk] = buildWeekendSectionsFromSessions({ sessions: [{ ...session, publicTalk }], activeUsers });
    const talkKeys = [publicTalk.discourseAssignmentKey, publicTalk.speakerAssignmentKey];
    const position = sections.findIndex(({ assignments }) =>
      assignments.some(({ assignmentKey }) => talkKeys.includes(assignmentKey)));
    return position < 0
      ? [talk, ...sections]
      : sections.map((section, current) => (current === position ? mergeTalkSection(section, talk) : section));
  }, stored);
  return program.map((section, order) => ({ ...section, order }));
};
