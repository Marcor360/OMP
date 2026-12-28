import { Timestamp } from 'firebase-admin/firestore';

import { fallbackAssignmentTitle } from '../../shared/meeting-program-templates.js';
import type {
  MeetingAssignmentScope,
  MeetingColorToken,
  MeetingSectionType,
} from '../../shared/meeting-program-templates.js';

export type { MeetingAssignmentScope };

export type NormalizedMeetingType = 'midweek' | 'weekend';
export type MeetingPublicationStatus = 'draft' | 'awaiting_assignments' | 'published';

const MEETING_PUBLICATION_FLOW: Record<
  MeetingPublicationStatus,
  MeetingPublicationStatus[]
> = {
  draft: ['awaiting_assignments'],
  awaiting_assignments: ['published'],
  published: ['awaiting_assignments'],
};

export const canTransitionPublicationStatus = (
  from: MeetingPublicationStatus,
  to: MeetingPublicationStatus
): boolean => from === to || MEETING_PUBLICATION_FLOW[from].includes(to);

export type MeetingAssigneeType =
  | 'registeredUser'
  | 'specialExternalRole'
  | 'informational';

export type MeetingSpecialRoleKey = 'circuitOverseer';

export const SPECIAL_CIRCUIT_OVERSEER_KEY: MeetingSpecialRoleKey =
  'circuitOverseer';

export interface NormalizedMeetingAssignee {
  id: string;
  assigneeType: MeetingAssigneeType;
  assigneeUserId?: string;
  assigneeNameSnapshot?: string;
  specialRoleKey?: MeetingSpecialRoleKey;
  publishNotificationSentAt?: Timestamp;
  reminderSentAt?: Timestamp;
}

export interface NormalizedMeetingAssignment {
  assignmentKey: string;
  sectionKey: string;
  title: string;
  /** Tema o funcion que se muestra junto a la parte. */
  roleLabel?: string;
  startTime?: string;
  endTime?: string;
  roomKey?: string;
  notes?: string;
  requiresAssistant?: boolean;
  durationMinutes?: number;
  assignmentScope: MeetingAssignmentScope;
  assignees: NormalizedMeetingAssignee[];
  controlledBy?: 'meetingEditor' | 'hospitalityMicrophones';
  lockedFromMeetingEditor?: boolean;
  sourceModule?: 'hospitalityMicrophones';
}

export interface NormalizedMeetingSection {
  sectionKey: string;
  title: string;
  order: number;
  sectionType?: MeetingSectionType;
  isRequired?: boolean;
  colorToken?: MeetingColorToken;
  isEnabled: boolean;
  assignments: NormalizedMeetingAssignment[];
}

export interface MeetingAssignmentTarget {
  targetKey: string;
  userId: string;
  sectionKey: string;
  sectionTitle: string;
  assignmentKey: string;
  assignmentTitle: string;
  assigneeId: string;
}

const normalizeText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const SECTION_TYPES: readonly MeetingSectionType[] = ['predefined', 'dynamic', 'special'];
const COLOR_TOKENS: readonly MeetingColorToken[] = ['blue', 'indigo', 'orange', 'red', 'green', 'teal', 'dark'];
const ASSIGNMENT_TEXT_FIELDS = ['roleLabel', 'startTime', 'endTime', 'roomKey', 'notes'] as const;

/** Copia solo los campos con valor: Firestore no acepta undefined. */
const definedFields = <T extends object, K extends keyof T>(source: T, keys: readonly K[]): Partial<Pick<T, K>> =>
  Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]])) as Partial<Pick<T, K>>;

const normalizedComparableText = (value: unknown): string => {
  const text = normalizeText(value) ?? '';

  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};

const inferSpecialRoleFromName = (
  name: string | undefined
): MeetingSpecialRoleKey | undefined => {
  if (!name) return undefined;

  if (normalizedComparableText(name).includes('superintendente de circuito')) {
    return SPECIAL_CIRCUIT_OVERSEER_KEY;
  }

  return undefined;
};

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  return value as Record<string, unknown>;
};

const toTimestamp = (value: unknown): Timestamp | undefined => {
  if (value instanceof Timestamp) {
    return value;
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return Timestamp.fromDate(value);
  }

  const raw = asRecord(value);
  if (!raw) {
    return undefined;
  }

  const toDate = raw.toDate;
  if (typeof toDate === 'function') {
    const date = (toDate as () => Date)();
    if (!Number.isNaN(date.getTime())) {
      return Timestamp.fromDate(date);
    }
  }

  const seconds = raw.seconds;
  const nanoseconds = raw.nanoseconds;

  if (typeof seconds === 'number' && typeof nanoseconds === 'number') {
    return new Timestamp(seconds, nanoseconds);
  }

  return undefined;
};

const normalizeAssignee = (
  value: unknown,
  fallbackPrefix: string,
  index: number
): NormalizedMeetingAssignee => {
  const raw = asRecord(value) ?? {};
  const fallbackId = `${fallbackPrefix}-assignee-${index + 1}`;

  if (
    raw.assigneeType === 'registeredUser' ||
    raw.assigneeType === 'specialExternalRole' ||
    raw.assigneeType === 'informational'
  ) {
    const assigneeType = raw.assigneeType;
    const userId = normalizeText(raw.assigneeUserId);
    const nameSnapshot = normalizeText(raw.assigneeNameSnapshot);
    const specialRoleKey =
      raw.specialRoleKey === SPECIAL_CIRCUIT_OVERSEER_KEY
        ? SPECIAL_CIRCUIT_OVERSEER_KEY
        : inferSpecialRoleFromName(nameSnapshot);

    return {
      id: normalizeText(raw.id) ?? fallbackId,
      assigneeType,
      assigneeUserId: assigneeType === 'registeredUser' ? userId : undefined,
      assigneeNameSnapshot: nameSnapshot,
      specialRoleKey:
        assigneeType === 'specialExternalRole' ? specialRoleKey : undefined,
      publishNotificationSentAt: toTimestamp(raw.publishNotificationSentAt),
      reminderSentAt: toTimestamp(raw.reminderSentAt),
    };
  }

  const mode = raw.mode;
  const displayName = normalizeText(raw.displayName);
  const specialRoleFromMode =
    mode === 'specialRole' && raw.specialRoleKey === SPECIAL_CIRCUIT_OVERSEER_KEY
      ? SPECIAL_CIRCUIT_OVERSEER_KEY
      : inferSpecialRoleFromName(displayName);

  if (mode === 'specialRole' || specialRoleFromMode) {
    return {
      id: normalizeText(raw.id) ?? fallbackId,
      assigneeType: 'specialExternalRole',
      assigneeNameSnapshot:
        displayName ?? 'Superintendente de circuito',
      specialRoleKey: SPECIAL_CIRCUIT_OVERSEER_KEY,
      publishNotificationSentAt: toTimestamp(raw.publishNotificationSentAt),
      reminderSentAt: toTimestamp(raw.reminderSentAt),
    };
  }

  if (mode === 'manual') {
    return {
      id: normalizeText(raw.id) ?? fallbackId,
      assigneeType: 'informational',
      assigneeNameSnapshot: displayName,
      publishNotificationSentAt: toTimestamp(raw.publishNotificationSentAt),
      reminderSentAt: toTimestamp(raw.reminderSentAt),
    };
  }

  return {
    id: normalizeText(raw.id) ?? fallbackId,
    assigneeType: 'registeredUser',
    assigneeUserId: normalizeText(raw.userId) ?? normalizeText(raw.assigneeUserId),
    assigneeNameSnapshot: displayName ?? normalizeText(raw.assigneeNameSnapshot),
    publishNotificationSentAt: toTimestamp(raw.publishNotificationSentAt),
    reminderSentAt: toTimestamp(raw.reminderSentAt),
  };
};

const normalizeAssignmentScope = (
  raw: Record<string, unknown>,
  assignees: NormalizedMeetingAssignee[]
): MeetingAssignmentScope => {
  if (raw.assignmentScope === 'internal' || raw.assignmentScope === 'informational') {
    return raw.assignmentScope;
  }

  const hasInformationalAssignee = assignees.some(
    (assignee) => assignee.assigneeType === 'informational'
  );

  if (hasInformationalAssignee) {
    return 'informational';
  }

  if (raw.assignmentType === 'song' || raw.assignmentType === 'other') {
    return 'informational';
  }

  return 'internal';
};

const normalizeAssignment = (
  sectionKey: string,
  value: unknown,
  index: number
): NormalizedMeetingAssignment => {
  const raw = asRecord(value) ?? {};
  const assignmentKey = normalizeText(raw.assignmentKey) ?? normalizeText(raw.id) ?? `${sectionKey}-assignment-${index + 1}`;

  const assigneesInput = Array.isArray(raw.assignees)
    ? raw.assignees
    : Array.isArray(raw.participants)
      ? raw.participants
      : [];

  const assignees = assigneesInput.map((assignee, assigneeIndex) =>
    normalizeAssignee(assignee, assignmentKey, assigneeIndex)
  );

  return {
    assignmentKey,
    sectionKey,
    title: normalizeText(raw.title) ?? fallbackAssignmentTitle(index),
    ...Object.fromEntries(ASSIGNMENT_TEXT_FIELDS.flatMap((field) => {
      const text = normalizeText(raw[field]);
      return text ? [[field, text]] : [];
    })),
    ...(typeof raw.durationMinutes === 'number' && Number.isFinite(raw.durationMinutes)
      ? { durationMinutes: raw.durationMinutes }
      : {}),
    ...(sectionKey === 'applyYourselfToTheFieldMinistry' && raw.requiresAssistant === true ? { requiresAssistant: true } : {}),
    assignmentScope: normalizeAssignmentScope(raw, assignees),
    assignees,
    controlledBy:
      raw.controlledBy === 'meetingEditor' || raw.controlledBy === 'hospitalityMicrophones'
        ? raw.controlledBy
        : undefined,
    lockedFromMeetingEditor: raw.lockedFromMeetingEditor === true,
    sourceModule: raw.sourceModule === 'hospitalityMicrophones' ? raw.sourceModule : undefined,
  };
};

const normalizeSection = (
  value: unknown,
  index: number
): NormalizedMeetingSection | null => {
  const raw = asRecord(value);

  if (!raw) {
    return null;
  }

  const sectionKey =
    normalizeText(raw.sectionKey) ?? normalizeText(raw.id) ?? `section-${index + 1}`;

  const assignmentsInput = Array.isArray(raw.assignments)
    ? raw.assignments
    : Array.isArray(raw.items)
      ? raw.items
      : [];

  return {
    sectionKey,
    title: normalizeText(raw.title) ?? `Seccion ${index + 1}`,
    order:
      typeof raw.order === 'number' && Number.isFinite(raw.order)
        ? raw.order
        : index,
    ...(SECTION_TYPES.includes(raw.sectionType as MeetingSectionType)
      ? { sectionType: raw.sectionType as MeetingSectionType }
      : {}),
    ...(typeof raw.isRequired === 'boolean' ? { isRequired: raw.isRequired } : {}),
    ...(COLOR_TOKENS.includes(raw.colorToken as MeetingColorToken)
      ? { colorToken: raw.colorToken as MeetingColorToken }
      : {}),
    isEnabled: raw.isEnabled !== false,
    assignments: assignmentsInput.map((assignment, assignmentIndex) =>
      normalizeAssignment(sectionKey, assignment, assignmentIndex)
    ),
  };
};

export const normalizeMeetingSectionsFromDoc = (
  data: Record<string, unknown>
): NormalizedMeetingSection[] => {
  const sectionsInput = Array.isArray(data.sections)
    ? data.sections
    : Array.isArray(data.midweekSections)
      ? data.midweekSections
      : [];

  const parsed = sectionsInput
    .map((section, sectionIndex) => normalizeSection(section, sectionIndex))
    .filter((section): section is NormalizedMeetingSection => section !== null)
    .sort((left, right) => left.order - right.order)
    .map((section, sectionIndex) => ({ ...section, order: sectionIndex }));

  return parsed;
};

export const buildAssignedUserIdsFromSections = (
  sections: NormalizedMeetingSection[]
): string[] => {
  const ids = new Set<string>();

  sections.forEach((section) => {
    if (!section.isEnabled) return;

    section.assignments.forEach((assignment) => {
      if (assignment.assignmentScope !== 'internal') return;

      assignment.assignees.forEach((assignee) => {
        if (assignee.assigneeType !== 'registeredUser') return;
        const userId = normalizeText(assignee.assigneeUserId);
        if (userId) {
          ids.add(userId);
        }
      });
    });
  });

  return Array.from(ids);
};

const buildTargetKey = (
  sectionKey: string,
  assignmentKey: string,
  assigneeId: string,
  userId: string
): string => `${sectionKey}::${assignmentKey}::${assigneeId}::${userId}`;

export const collectRegisteredInternalAssignmentTargets = (
  sections: NormalizedMeetingSection[]
): MeetingAssignmentTarget[] => {
  const targets: MeetingAssignmentTarget[] = [];

  sections.forEach((section) => {
    if (!section.isEnabled) return;

    section.assignments.forEach((assignment) => {
      if (assignment.assignmentScope !== 'internal') return;

      assignment.assignees.forEach((assignee) => {
        if (assignee.assigneeType !== 'registeredUser') return;

        const userId = normalizeText(assignee.assigneeUserId);
        if (!userId) return;

        const target: MeetingAssignmentTarget = {
          targetKey: buildTargetKey(
            section.sectionKey,
            assignment.assignmentKey,
            assignee.id,
            userId
          ),
          userId,
          sectionKey: section.sectionKey,
          sectionTitle: section.title,
          assignmentKey: assignment.assignmentKey,
          assignmentTitle: assignment.title,
          assigneeId: assignee.id,
        };

        targets.push(target);
      });
    });
  });

  return targets;
};

const collectNotifiedTargetKeys = (sections: NormalizedMeetingSection[]): Set<string> => {
  const sentTargetKeys = new Set<string>();

  sections.forEach((section) => {
    if (!section.isEnabled) return;

    section.assignments.forEach((assignment) => {
      if (assignment.assignmentScope !== 'internal') return;

      assignment.assignees.forEach((assignee) => {
        if (assignee.assigneeType !== 'registeredUser') return;
        const userId = normalizeText(assignee.assigneeUserId);
        if (!userId || !assignee.publishNotificationSentAt) return;

        sentTargetKeys.add(
          buildTargetKey(section.sectionKey, assignment.assignmentKey, assignee.id, userId)
        );
      });
    });
  });

  return sentTargetKeys;
};

export const getUnnotifiedPublishTargets = (
  sections: NormalizedMeetingSection[]
): MeetingAssignmentTarget[] => {
  const notified = collectNotifiedTargetKeys(sections);
  return collectRegisteredInternalAssignmentTargets(sections)
    .filter(({ targetKey }) => !notified.has(targetKey));
};

/**
 * Personas que ya recibieron el aviso de una parte y dejaron de tenerla. Los
 * puestos de una lista publicada avisan de sus cambios por su cuenta.
 */
export const getWithdrawnTargets = (
  before: NormalizedMeetingSection[],
  after: NormalizedMeetingSection[]
): MeetingAssignmentTarget[] => {
  const partKey = ({ sectionKey, assignmentKey, userId }: MeetingAssignmentTarget) =>
    JSON.stringify([sectionKey, assignmentKey, userId]);
  const notified = collectNotifiedTargetKeys(before);
  const current = new Set(collectRegisteredInternalAssignmentTargets(after).map(partKey));
  const editable = before.map((section) => ({
    ...section,
    assignments: section.assignments.filter(({ controlledBy }) => controlledBy !== 'hospitalityMicrophones'),
  }));
  const withdrawn = collectRegisteredInternalAssignmentTargets(editable)
    .filter((target) => notified.has(target.targetKey) && !current.has(partKey(target)));
  return [...new Map(withdrawn.map((target) => [partKey(target), target])).values()];
};

export const getPendingReminderTargets = (
  sections: NormalizedMeetingSection[]
): MeetingAssignmentTarget[] => {
  const targets = collectRegisteredInternalAssignmentTargets(sections);

  const sentTargetKeys = new Set<string>();

  sections.forEach((section) => {
    if (!section.isEnabled) return;

    section.assignments.forEach((assignment) => {
      if (assignment.assignmentScope !== 'internal') return;

      assignment.assignees.forEach((assignee) => {
        if (assignee.assigneeType !== 'registeredUser') return;
        const userId = normalizeText(assignee.assigneeUserId);
        if (!userId || !assignee.reminderSentAt) return;

        sentTargetKeys.add(
          buildTargetKey(section.sectionKey, assignment.assignmentKey, assignee.id, userId)
        );
      });
    });
  });

  return targets.filter((target) => !sentTargetKeys.has(target.targetKey));
};

const mapSectionsWithAssigneeUpdate = (
  sections: NormalizedMeetingSection[],
  targetKeys: Set<string>,
  mode: 'publish' | 'reminder',
  sentAt: Timestamp
): NormalizedMeetingSection[] => {
  return sections.map((section) => ({
    ...section,
    assignments: section.assignments.map((assignment) => ({
      ...assignment,
      assignees: assignment.assignees.map((assignee) => {
        if (assignee.assigneeType !== 'registeredUser') {
          return assignee;
        }

        const userId = normalizeText(assignee.assigneeUserId);
        if (!userId) {
          return assignee;
        }

        const key = buildTargetKey(
          section.sectionKey,
          assignment.assignmentKey,
          assignee.id,
          userId
        );

        if (!targetKeys.has(key)) {
          return assignee;
        }

        if (mode === 'publish') {
          return {
            ...assignee,
            publishNotificationSentAt: sentAt,
          };
        }

        return {
          ...assignee,
          reminderSentAt: sentAt,
        };
      }),
    })),
  }));
};

export const markPublishNotificationSentAt = (
  sections: NormalizedMeetingSection[],
  targetKeys: Set<string>,
  sentAt: Timestamp
): NormalizedMeetingSection[] =>
  mapSectionsWithAssigneeUpdate(sections, targetKeys, 'publish', sentAt);

export const markReminderSentAt = (
  sections: NormalizedMeetingSection[],
  targetKeys: Set<string>,
  sentAt: Timestamp
): NormalizedMeetingSection[] =>
  mapSectionsWithAssigneeUpdate(sections, targetKeys, 'reminder', sentAt);

export const clearMeetingNotificationMarkers = (
  sections: NormalizedMeetingSection[]
): NormalizedMeetingSection[] => {
  return sections.map((section) => ({
    ...section,
    assignments: section.assignments.map((assignment) => ({
      ...assignment,
      assignees: assignment.assignees.map((assignee) => ({
        id: assignee.id,
        assigneeType: assignee.assigneeType,
        assigneeUserId: assignee.assigneeUserId,
        assigneeNameSnapshot: assignee.assigneeNameSnapshot,
        specialRoleKey: assignee.specialRoleKey,
      })),
    })),
  }));
};

export const toFirestoreSectionsPayload = (
  sections: NormalizedMeetingSection[]
): Record<string, unknown>[] => {
  const toFirestoreAssigneePayload = (
    assignee: NormalizedMeetingAssignee
  ): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      id: assignee.id,
      assigneeType: assignee.assigneeType,
    };

    if (assignee.assigneeUserId !== undefined) {
      payload.assigneeUserId = assignee.assigneeUserId;
    }

    if (assignee.assigneeNameSnapshot !== undefined) {
      payload.assigneeNameSnapshot = assignee.assigneeNameSnapshot;
    }

    if (assignee.specialRoleKey !== undefined) {
      payload.specialRoleKey = assignee.specialRoleKey;
    }

    if (assignee.publishNotificationSentAt !== undefined) {
      payload.publishNotificationSentAt = assignee.publishNotificationSentAt;
    }

    if (assignee.reminderSentAt !== undefined) {
      payload.reminderSentAt = assignee.reminderSentAt;
    }

    return payload;
  };

  return sections.map((section) => ({
    sectionKey: section.sectionKey,
    title: section.title,
    order: section.order,
    ...definedFields(section, ['sectionType', 'isRequired', 'colorToken']),
    isEnabled: section.isEnabled,
    assignments: section.assignments.map((assignment) => ({
      assignmentKey: assignment.assignmentKey,
      sectionKey: assignment.sectionKey,
      title: assignment.title,
      ...definedFields(assignment, [...ASSIGNMENT_TEXT_FIELDS, 'durationMinutes', 'requiresAssistant']),
      assignmentScope: assignment.assignmentScope,
      ...(assignment.controlledBy !== undefined ? { controlledBy: assignment.controlledBy } : {}),
      ...(assignment.lockedFromMeetingEditor !== undefined
        ? { lockedFromMeetingEditor: assignment.lockedFromMeetingEditor }
        : {}),
      ...(assignment.sourceModule !== undefined ? { sourceModule: assignment.sourceModule } : {}),
      assignees: assignment.assignees.map((assignee) =>
        toFirestoreAssigneePayload(assignee)
      ),
    })),
  }));
};

export const resolveMeetingType = (
  data: Record<string, unknown>
): NormalizedMeetingType => {
  const type = normalizeText(data.type);
  const category = normalizeText(data.meetingCategory);

  if (type === 'midweek' || category === 'midweek') {
    return 'midweek';
  }

  return 'weekend';
};

export const resolveMeetingDate = (
  data: Record<string, unknown>
): Timestamp | undefined => {
  return toTimestamp(data.meetingDate) ?? toTimestamp(data.startDate);
};

export const toDateLabel = (timestamp: Timestamp): string => {
  return timestamp.toDate().toLocaleDateString('es-MX', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};
