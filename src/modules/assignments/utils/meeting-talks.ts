import { UNSET_TALK_TITLE } from '@/functions/src/shared/meeting-program-templates';
import {
  buildWeekendSectionsFromSessions,
  extractWeekendSessionsFromSections,
  withOtherWeekendSections,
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

/** Programa completo de la reunión en el que solo cambian los discursos públicos. */
export const buildSectionsWithTalks = (
  meeting: Meeting,
  talks: PublicTalk[],
  activeUsers: ActiveCongregationUser[]
): MeetingProgramSection[] => {
  const stored = buildMeetingProgramFromMeeting(meeting);
  const sessions = extractWeekendSessionsFromSections(stored).map((session, index) => {
    const publicTalk = talks[index] ?? session.publicTalk;
    // El servidor sustituye un título vacío por "Asignacion 1".
    return { ...session, publicTalk: { ...publicTalk, discourseTitle: publicTalk.discourseTitle.trim() || UNSET_TALK_TITLE } };
  });
  return withOtherWeekendSections(buildWeekendSectionsFromSessions({ sessions, activeUsers }), stored);
};
