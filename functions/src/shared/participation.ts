// Shared by the planner and the user administration callables.
import type { UserUnavailablePeriod } from './unavailability';

export const participationRoles = [
  'chairman', 'microphone', 'attendant', 'audioVideo', 'watchtowerReader', 'midweekBibleStudyReader',
  'speaker', 'cleaning',
] as const;
export type ParticipationRole = typeof participationRoles[number];
export type PlannedMeetingType = 'midweek' | 'weekend';
export type Participation = {
  roles: ParticipationRole[];
  monthlyLimit: number;
  once?: boolean;
  exhausted?: boolean;
  /** Limita el rol chairman a un tipo de reunion. Ausente: preside en ambas, como los perfiles anteriores. */
  chairmanOnly?: PlannedMeetingType;
};

export function readParticipation(value: unknown): Participation | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { roles, monthlyLimit, once, exhausted, chairmanOnly } = value as Partial<Participation>;
  if (!Array.isArray(roles) || !roles.every(role => participationRoles.includes(role))
      || typeof monthlyLimit !== 'number' || !Number.isInteger(monthlyLimit)
      || (once !== undefined && typeof once !== 'boolean') || monthlyLimit < 1 || monthlyLimit > 31
      || (chairmanOnly !== undefined && chairmanOnly !== 'midweek' && chairmanOnly !== 'weekend')) return undefined;
  return {
    roles: [...new Set(roles)],
    monthlyLimit,
    ...(once ? { once, ...(exhausted === true ? { exhausted } : {}) } : {}),
    ...(chairmanOnly && roles.includes('chairman') ? { chairmanOnly } : {}),
  };
}

export const presidesAt = (profile: Participation, meetingType: PlannedMeetingType): boolean =>
  profile.roles.includes('chairman') && (!profile.chairmanOnly || profile.chairmanOnly === meetingType);

/** meetingType solo cambia el resultado de chairman. */
export function participationAllows(profile: Participation, role: string, meetingType?: PlannedMeetingType): boolean {
  if (role === 'chairman' && meetingType && !presidesAt(profile, meetingType)) return false;
  return !profile.exhausted && profile.roles.some(group => group === role
    || (group === 'microphone' && role.startsWith('microphone'))
    || (group === 'attendant' && role.startsWith('attendant')));
}

interface ProgramPart {
  assignmentKey?: string;
  title?: string;
  roleLabel?: string;
  startTime?: string;
  assignees?: { assigneeUserId?: string }[];
}
interface ProgramSection { sectionKey?: string; isEnabled?: boolean; assignments?: ProgramPart[] }

export function programReservations(sections: ProgramSection[] = [], startMinute?: number) {
  const readers = new Set<string>();
  const opening = new Set<string>();
  for (const section of sections) {
    if (section.isEnabled === false || section.sectionKey === 'hospitalityMicrophones') continue;
    for (const [index, part] of (section.assignments ?? []).entries()) {
      const isReader = /lector|lectura|reader|bible reading/i.test([part.roleLabel, part.title].join(' '));
      const time = part.startTime?.match(/^(\d{1,2}):(\d{2})$/);
      const offset = time && startMinute !== undefined
        ? Number(time[1]) * 60 + Number(time[2]) - startMinute : undefined;
      const isOpening = offset !== undefined ? offset >= 0 && offset < 10
        : section.sectionKey === 'treasuresOfTheBible' && index === 0;
      for (const person of part.assignees ?? []) {
        if (!person.assigneeUserId) continue;
        if (isReader) readers.add(person.assigneeUserId);
        if (isOpening) opening.add(person.assigneeUserId);
      }
    }
  }
  return { readers, opening };
}

export function meetingStartMinute(date?: Date) {
  if (!date || Number.isNaN(date.getTime())) return undefined;
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

export interface PlanningAvailability {
  /** `talk` marca una salida a discursar: no cuenta en el maximo de las listas de acomodadores. */
  history: { uid: string; date: string; weekend?: boolean; talk?: boolean }[];
  outgoingTalks: { speakerUserId: string; weekStartDate: string; weekEndDate: string; status: 'scheduled' }[];
  /** Ausente si las Functions desplegadas son anteriores a las fechas no disponibles. */
  unavailable?: UserUnavailablePeriod[];
}

export function cleaningParticipationAllowed(user: { participation?: unknown; cleaningEligible?: unknown }) {
  const profile = readParticipation(user.participation);
  return user.cleaningEligible !== false && (!profile || participationAllows(profile, 'cleaning'));
}
