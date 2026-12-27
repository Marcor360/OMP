import type { MidweekPart, MidweekProgram } from '@/src/modules/printing/templates/midweek';
import type { PrintedGroup } from '@/src/modules/printing/templates/preaching-groups';
import type { PrintContext } from '@/src/modules/printing/types/printing.types';
import type { MidweekMeeting } from '@/src/services/meetings/midweek-meeting.mapper';
import type { MeetingProgramAssignment } from '@/src/types/meeting/program';
import type { PreachingGroup } from '@/src/types/territory';
import { formatDateKey } from '@/src/utils/dates/date-key';

/** Texto que guarda el editor cuando nadie tiene la parte; en papel se deja el espacio. */
const UNASSIGNED = 'Sin asignar';
/** La plantilla de reuniones guarda este título sin acentos. */
const STORED_BIBLE_STUDY_TITLE = 'Estudio biblico de la congregacion';

const toPart = (assignment: MeetingProgramAssignment, t: PrintContext['t']): MidweekPart => ({
  title: assignment.title === STORED_BIBLE_STUDY_TITLE ? t('printing.bibleStudy') : assignment.title,
  role: assignment.roleLabel,
  minutes: assignment.durationMinutes || undefined,
  people: assignment.assignees
    .map(({ assigneeNameSnapshot }) => assigneeNameSnapshot?.trim() ?? '')
    .filter((name) => name && name !== UNASSIGNED),
  isNumbered: assignment.controlledBy !== 'hospitalityMicrophones',
});

export const toMidweekProgram = (meeting: MidweekMeeting, t: PrintContext['t']): MidweekProgram => ({
  dateKey: formatDateKey((meeting.meetingDate ?? meeting.startDate).toDate()),
  bibleReading: meeting.bibleReading,
  chairman: meeting.chairman,
  openingSong: meeting.openingSong,
  openingPrayer: meeting.openingPrayer,
  middleSong: meeting.middleSong,
  closingSong: meeting.closingSong,
  closingPrayer: meeting.closingPrayer,
  sections: (meeting.sections ?? [])
    .filter(({ isEnabled }) => isEnabled)
    .sort((left, right) => left.order - right.order)
    .map(({ sectionKey, title, assignments }) => ({
      key: sectionKey, title, parts: assignments.map((assignment) => toPart(assignment, t)),
    })),
});

const withoutFirst = (names: readonly string[], excluded: string | null | undefined): string[] => {
  const index = excluded ? names.indexOf(excluded) : -1;
  return names.filter((_, position) => position !== index);
};

/** Encabezan el grupo, así que salen de los integrantes; un homónimo se conserva. */
export const toPrintedGroups = (groups: readonly PreachingGroup[]): PrintedGroup[] =>
  groups
    .filter(({ isActive }) => isActive)
    .map(({ name, captainName, assistantName, memberNames }) => ({
      name,
      superintendent: captainName,
      assistant: assistantName ?? undefined,
      members: withoutFirst(withoutFirst(memberNames, captainName), assistantName)
        .sort((left, right) => left.localeCompare(right, 'es')),
    }));
