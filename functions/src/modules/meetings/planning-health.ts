import {
  buildAssignedUserIdsFromSections,
  normalizeMeetingSectionsFromDoc,
} from './meeting-sections.js';

type FirestoreRecord = Record<string, unknown>;

export type PlanningHealthMeeting = FirestoreRecord & { weekStartDate: string };

export type PlanningHealthOutgoingTalk = {
  speakerUserId: string;
  weekStartDate: string;
};

export type PlanningHealthSummary = {
  pendingDrafts: { meetings: number; hospitality: number };
  emptySlots: number;
  meetingsWithEmptySlots: number;
  conflicts: number;
};

const isWeekendMeeting = (meeting: FirestoreRecord): boolean =>
  meeting.meetingCategory === 'weekend' || meeting.type === 'weekend';

const isCancelled = (meeting: FirestoreRecord): boolean => meeting.status === 'cancelled';

/** Puestos internos habilitados que siguen sin persona asignada. */
export const countEmptySlots = (meeting: FirestoreRecord): number =>
  normalizeMeetingSectionsFromDoc(meeting)
    .filter((section) => section.isEnabled)
    .flatMap((section) => section.assignments)
    .filter((assignment) => assignment.assignmentScope === 'internal' && assignment.assignees.length === 0)
    .length;

/** Personas con cualquier asignación en la reunión, incluido quien preside. */
export const meetingParticipantIds = (meeting: FirestoreRecord): Set<string> => {
  const ids = new Set(buildAssignedUserIdsFromSections(normalizeMeetingSectionsFromDoc(meeting)));
  if (typeof meeting.chairmanUserId === 'string' && meeting.chairmanUserId.trim()) {
    ids.add(meeting.chairmanUserId.trim());
  }
  return ids;
};

/**
 * Resume el estado de planificación sin exponer nombres: solo conteos.
 * Conflicto = un hermano sale a discursar la misma semana en que tiene
 * cualquier asignación en la reunión de fin de semana. Limpieza no cuenta.
 */
export const summarizePlanningHealth = (params: {
  meetings: PlanningHealthMeeting[];
  outgoingTalks: PlanningHealthOutgoingTalk[];
  hospitalityDrafts: number;
}): PlanningHealthSummary => {
  const activeMeetings = params.meetings.filter((meeting) => !isCancelled(meeting));
  const slotCounts = activeMeetings.map(countEmptySlots);
  const weekendParticipants = new Map<string, Set<string>>();

  activeMeetings.filter(isWeekendMeeting).forEach((meeting) => {
    const current = weekendParticipants.get(meeting.weekStartDate) ?? new Set<string>();
    meetingParticipantIds(meeting).forEach((id) => current.add(id));
    weekendParticipants.set(meeting.weekStartDate, current);
  });

  return {
    pendingDrafts: {
      meetings: activeMeetings.filter((meeting) => meeting.publicationStatus !== 'published').length,
      hospitality: params.hospitalityDrafts,
    },
    emptySlots: slotCounts.reduce((total, count) => total + count, 0),
    meetingsWithEmptySlots: slotCounts.filter((count) => count > 0).length,
    conflicts: params.outgoingTalks.filter((talk) =>
      weekendParticipants.get(talk.weekStartDate)?.has(talk.speakerUserId) === true
    ).length,
  };
};
