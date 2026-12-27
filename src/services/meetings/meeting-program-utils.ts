import { Timestamp } from 'firebase/firestore';

import {
  Meeting,
} from '@/src/types/meeting';
import {
  MeetingAssignmentAssignee,
  MeetingProgramSection,
  MeetingProgramType,
  MeetingPublicationStatus,
  MeetingSpecialRoleKey,
  SPECIAL_CIRCUIT_OVERSEER_KEY,
  buildMeetingSearchableText,
  collectAssignedUserIds,
  createDefaultSectionsForMeetingType,
  normalizeMeetingSections,
} from '@/src/types/meeting/program';
import {
  MidweekAssignment,
  MidweekMeetingSection,
  ParticipantAssignment,
} from '@/src/types/midweek-meeting';

export interface MeetingPublishValidationResult {
  isValid: boolean;
  assignedUserIds: string[];
  errors: string[];
}

export interface MeetingNormalizedPayload {
  meetingDate: Timestamp;
  publicationStatus: MeetingPublicationStatus;
  sections: MeetingProgramSection[];
  assignedUserIds: string[];
  searchableText: string;
}

const normalizeText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const normalizeSpecialRoleFromName = (
  value: string | undefined
): MeetingSpecialRoleKey | undefined => {
  if (!value) return undefined;

  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.includes('superintendente de circuito')) {
    return SPECIAL_CIRCUIT_OVERSEER_KEY;
  }

  return undefined;
};

const toProgramAssigneeFromLegacyParticipant = (
  participant: ParticipantAssignment
): MeetingAssignmentAssignee => {
  if (
    participant.mode === 'specialRole' &&
    participant.specialRoleKey === SPECIAL_CIRCUIT_OVERSEER_KEY
  ) {
    return {
      id: participant.id,
      assigneeType: 'specialExternalRole',
      assigneeUserId: undefined,
      assigneeNameSnapshot:
        participant.displayName || 'Superintendente de circuito',
      specialRoleKey: SPECIAL_CIRCUIT_OVERSEER_KEY,
      externalCongregationName: undefined,
      publishNotificationSentAt: undefined,
      reminderSentAt: undefined,
    };
  }

  if (participant.mode === 'user' && participant.userId) {
    return {
      id: participant.id,
      assigneeType: 'registeredUser',
      assigneeUserId: participant.userId,
      assigneeNameSnapshot: participant.displayName,
      specialRoleKey: undefined,
      externalCongregationName: undefined,
      publishNotificationSentAt: undefined,
      reminderSentAt: undefined,
    };
  }

  const specialRole = normalizeSpecialRoleFromName(participant.displayName);

  if (specialRole) {
    return {
      id: participant.id,
      assigneeType: 'specialExternalRole',
      assigneeUserId: undefined,
      assigneeNameSnapshot: participant.displayName,
      specialRoleKey: specialRole,
      externalCongregationName: undefined,
      publishNotificationSentAt: undefined,
      reminderSentAt: undefined,
    };
  }

  return {
    id: participant.id,
    assigneeType: 'informational',
    assigneeUserId: undefined,
    assigneeNameSnapshot: participant.displayName,
    specialRoleKey: undefined,
    externalCongregationName: undefined,
    publishNotificationSentAt: undefined,
    reminderSentAt: undefined,
  };
};

export const inferMeetingProgramType = (meeting: Pick<Meeting, 'type' | 'meetingCategory'>): MeetingProgramType => {
  if (meeting.type === 'midweek' || meeting.meetingCategory === 'midweek') {
    return 'midweek';
  }

  return 'weekend';
};

const toProgramAssignmentScopeFromLegacy = (assignment: MidweekAssignment) => {
  if (assignment.participants.some((participant) => participant.mode === 'manual')) {
    return 'informational' as const;
  }

  if (
    assignment.assignmentType === 'song' ||
    assignment.assignmentType === 'other'
  ) {
    return 'informational' as const;
  }

  return 'internal' as const;
};

export const convertLegacyMidweekSectionsToProgramSections = (
  legacySections: MidweekMeetingSection[]
): MeetingProgramSection[] => {
  if (!Array.isArray(legacySections) || legacySections.length === 0) {
    return createDefaultSectionsForMeetingType('midweek');
  }

  const mapped = legacySections.map((section, sectionIndex) => ({
    sectionKey: section.id,
    title: section.title,
    order: section.order ?? sectionIndex,
    sectionType: 'predefined' as const,
    isRequired: true,
    isEnabled: true,
    assignments: section.items.map((assignment) => ({
      assignmentKey: assignment.id,
      sectionKey: section.id,
      title: assignment.title,
      roleLabel: undefined,
      assignmentScope: toProgramAssignmentScopeFromLegacy(assignment),
      ...(assignment.participants[1]?.isAssistant ? { requiresAssistant: true } : {}),
      assignees:
        assignment.participants.length > 0
          ? assignment.participants.map(toProgramAssigneeFromLegacyParticipant)
          : [
              {
                id: `${assignment.id}-fallback-assignee`,
                assigneeType: 'registeredUser',
                assigneeNameSnapshot: '',
              },
            ],
      roomKey: assignment.roomKey,
      startTime: assignment.startTime,
      endTime: assignment.endTime,
      durationMinutes: assignment.durationMinutes,
      allowCircuitOverseerOption: true,
      notes: assignment.notes,
    })),
  }));

  return normalizeMeetingSections(mapped, 'midweek');
};

const toLegacyParticipantFromProgramAssignee = (
  assignee: MeetingAssignmentAssignee,
  fallbackIndex: number
): ParticipantAssignment => {
  if (assignee.assigneeType === 'registeredUser') {
    return {
      id: assignee.id || `legacy-participant-${fallbackIndex + 1}`,
      mode: 'user',
      userId: assignee.assigneeUserId,
      displayName: assignee.assigneeNameSnapshot ?? '',
      specialRoleKey: undefined,
      roleLabel: undefined,
      gender: undefined,
      isAssistant: false,
    };
  }

  if (assignee.assigneeType === 'specialExternalRole') {
    return {
      id: assignee.id || `legacy-participant-${fallbackIndex + 1}`,
      mode: 'specialRole',
      userId: undefined,
      displayName: assignee.assigneeNameSnapshot || 'Superintendente de circuito',
      specialRoleKey: SPECIAL_CIRCUIT_OVERSEER_KEY,
      roleLabel: undefined,
      gender: undefined,
      isAssistant: false,
    };
  }

  return {
    id: assignee.id || `legacy-participant-${fallbackIndex + 1}`,
    mode: 'manual',
    userId: undefined,
    displayName: assignee.assigneeNameSnapshot ?? '',
    specialRoleKey: undefined,
    roleLabel: undefined,
    gender: undefined,
    isAssistant: false,
  };
};

export const convertProgramSectionsToLegacyMidweekSections = (
  sections: MeetingProgramSection[]
): MidweekMeetingSection[] => {
  const coreSectionKeys = [
    'treasuresOfTheBible',
    'applyYourselfToTheFieldMinistry',
    'livingAsChristians',
  ];

  const filtered = sections
    .filter((section) => coreSectionKeys.includes(section.sectionKey))
    .sort((left, right) => left.order - right.order);

  return filtered.map((section, sectionIndex) => ({
    id: section.sectionKey as MidweekMeetingSection['id'],
    title: section.title,
    order: sectionIndex,
    items: section.assignments.map((assignment, assignmentIndex) => ({
      id: assignment.assignmentKey,
      sectionId: section.sectionKey as MidweekMeetingSection['id'],
      order: assignmentIndex,
      title: assignment.title,
      theme: undefined,
      durationMinutes: assignment.durationMinutes,
      notes: assignment.notes,
      roomKey: assignment.roomKey,
      startTime: assignment.startTime,
      endTime: assignment.endTime,
      participants: assignment.assignees.map((assignee, assigneeIndex) => ({
        ...toLegacyParticipantFromProgramAssignee(assignee, assigneeIndex),
        isAssistant: assignment.requiresAssistant === true && assigneeIndex === 1,
      })),
      isOptional: undefined,
      assignmentType: 'other',
    })),
  }));
};


const normalizeAssigneeForStorage = (
  assignee: MeetingAssignmentAssignee
): MeetingAssignmentAssignee => {
  const normalizedNameSnapshot = normalizeText(assignee.assigneeNameSnapshot);
  const fallbackInformationalName = normalizedNameSnapshot ?? 'Sin asignar';

  if (assignee.assigneeType === 'registeredUser') {
    const normalizedUserId = normalizeText(assignee.assigneeUserId);

    // Si no hay UID valido, lo tratamos como informativo (sin notificaciones).
    // Esto evita guardar "registeredUser" incompletos que pueden ser rechazados al persistir.
    if (!normalizedUserId) {
      return {
        ...assignee,
        assigneeType: 'informational',
        assigneeUserId: undefined,
        assigneeNameSnapshot: fallbackInformationalName,
        specialRoleKey: undefined,
      };
    }

    return {
      ...assignee,
      assigneeType: 'registeredUser',
      assigneeUserId: normalizedUserId,
      assigneeNameSnapshot: normalizedNameSnapshot,
      specialRoleKey: undefined,
    };
  }

  if (assignee.assigneeType === 'specialExternalRole') {
    return {
      ...assignee,
      assigneeType: 'specialExternalRole',
      assigneeUserId: undefined,
      assigneeNameSnapshot: normalizedNameSnapshot,
    };
  }

  return {
    ...assignee,
    assigneeType: 'informational',
    assigneeUserId: undefined,
    assigneeNameSnapshot: normalizedNameSnapshot ?? 'Sin asignar',
    specialRoleKey: undefined,
  };
};

const normalizeSectionsForStorage = (
  sections: MeetingProgramSection[]
): MeetingProgramSection[] =>
  sections.map((section) => ({
    ...section,
    assignments: section.assignments.map((assignment) => {
      // Una vacante de ayudante no debe convertir al titular en informativo.
      const normalizedAssignees = assignment.assignees
        .filter((person, index) => !(assignment.requiresAssistant && index === 1
          && !person.assigneeUserId && !person.assigneeNameSnapshot?.trim()))
        .map(normalizeAssigneeForStorage);
      const hasInformationalAssignee = normalizedAssignees.some(
        (assignee) => assignee.assigneeType === 'informational'
      );
      const currentScope =
        assignment.assignmentScope === 'informational' ? 'informational' : 'internal';

      return {
        ...assignment,
        assignmentScope:
          currentScope === 'internal' && hasInformationalAssignee ?
            'informational' :
            currentScope,
        assignees: normalizedAssignees,
      };
    }),
  }));

export const normalizeMeetingProgramPayload = (params: {
  meetingType: MeetingProgramType;
  title: string;
  description?: string;
  startDate: Timestamp;
  meetingDate?: Timestamp;
  sections?: unknown;
  publicationStatus?: MeetingPublicationStatus;
  legacyMidweekSections?: MidweekMeetingSection[];
}): MeetingNormalizedPayload => {
  const normalizedMeetingDate = params.meetingDate ?? params.startDate;

  const sectionsFromInput = normalizeMeetingSections(params.sections, params.meetingType);

  const sections =
    params.meetingType === 'midweek' &&
    (!Array.isArray(params.sections) || sectionsFromInput.length === 0) &&
    Array.isArray(params.legacyMidweekSections)
      ? convertLegacyMidweekSectionsToProgramSections(params.legacyMidweekSections)
      : sectionsFromInput;

  const sanitizedSections = normalizeSectionsForStorage(sections);
  const assignedUserIds = collectAssignedUserIds(sanitizedSections);

  return {
    meetingDate: normalizedMeetingDate,
    publicationStatus: params.publicationStatus ?? 'draft',
    sections: sanitizedSections,
    assignedUserIds,
    searchableText: buildMeetingSearchableText({
      title: params.title,
      description: params.description,
      sections: sanitizedSections,
    }),
  };
};
export const buildMeetingProgramFromMeeting = (meeting: Meeting): MeetingProgramSection[] => {
  const meetingType = inferMeetingProgramType(meeting);

  if (Array.isArray(meeting.sections) && meeting.sections.length > 0) {
    return normalizeMeetingSections(meeting.sections, meetingType);
  }

  if (meetingType === 'midweek' && Array.isArray(meeting.midweekSections) && meeting.midweekSections.length > 0) {
    return convertLegacyMidweekSectionsToProgramSections(meeting.midweekSections);
  }

  return createDefaultSectionsForMeetingType(meetingType);
};

export const getSectionByKey = (
  sections: MeetingProgramSection[],
  sectionKey: string
): MeetingProgramSection | undefined => sections.find((section) => section.sectionKey === sectionKey);

export const getZoomFieldsFromSections = (sections: MeetingProgramSection[]): {
  zoomMeetingId?: string;
  zoomLink?: string;
  zoomPasscode?: string;
} => {
  const zoomSection = getSectionByKey(sections, 'zoom');

  if (!zoomSection) {
    return {};
  }

  const resolveFieldValue = (assignmentTitle: string): string | undefined => {
    const assignment = zoomSection.assignments.find((item) => item.title === assignmentTitle);
    if (!assignment) return undefined;

    const firstAssignee = assignment.assignees[0];
    return normalizeText(firstAssignee?.assigneeNameSnapshot);
  };

  return {
    zoomMeetingId: resolveFieldValue('ID de reunion'),
    zoomLink: resolveFieldValue('Enlace'),
    zoomPasscode: resolveFieldValue('Codigo de acceso'),
  };
};

export interface MeetingAssignmentNotificationTarget {
  userId: string;
  assignmentKey: string;
  assignmentTitle: string;
  sectionKey: string;
  sectionTitle: string;
}
