import { createHash } from 'node:crypto';
import { DocumentReference, FieldValue, GeoPoint, Timestamp, type Transaction } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { adminDb } from './config/firebaseAdmin.js';
import {
  buildAssignedUserIdsFromSections,
  normalizeMeetingSectionsFromDoc,
  resolveMeetingDate,
  resolveMeetingType,
  toFirestoreSectionsPayload,
  type NormalizedMeetingSection,
} from './modules/meetings/meeting-sections.js';
import {
  meetingAssignmentDeletionOperationId,
  meetingDeletionOperationId,
} from './modules/meetings/meeting-deletion.js';
import { assertMeetingPartLimits } from './planning-schedules/monthly-limits.js';
import { assertPublishedPostsKept } from './planning-schedules/published-posts.js';
import { assertAvailable } from './planning-schedules/unavailability.js';
import { assertMeetingVersion, updateMeetingFromSnapshot } from './modules/meetings/meeting-version.js';
import { assertAdministrativeBillingAccess, assertCongregationAccess } from './users/authorization.js';
import { parsePermissions } from './users/parsers.js';
import { requiresElderOrServant, resolveMeetingPart } from './shared/meeting-parts.js';
import { hasPermission } from './shared/permissions.js';
import { isElderOrServant } from './shared/privileges.js';
import type { UserPermissions } from './users/types.js';

type UserRole = 'admin' | 'supervisor' | 'user';
type ServiceAssignment = {
  position?: string;
  department?: string;
};
type MeetingPublicationStatus = 'draft' | 'awaiting_assignments' | 'published';
type MeetingProgramKind = 'midweek' | 'weekend';

type RequesterProfile = {
  role: UserRole;
  isActive: boolean;
  congregationId: string;
  displayName?: string;
  email?: string;
  servicePosition?: string;
  serviceDepartment?: string;
  serviceAssignments?: ServiceAssignment[];
  permissions?: UserPermissions;
  derivedPermissions?: UserPermissions;
};

type CreateMeetingByManagerPayload = {
  congregationId?: unknown;
  meetingData?: unknown;
};

type UpdateMeetingByManagerPayload = {
  congregationId?: unknown;
  meetingId?: unknown;
  meetingData?: unknown;
  scope?: unknown;
  expectedUpdatedAt?: unknown;
};

type DeleteMeetingByManagerPayload = {
  congregationId?: unknown;
  meetingId?: unknown;
};

type SyncMeetingCleaningAssignmentsPayload = {
  congregationId?: unknown;
  meetingId?: unknown;
  mode?: unknown;
  groups?: unknown;
  meetingTitle?: unknown;
  meetingDate?: unknown;
  assignedByName?: unknown;
};

type CreateMeetingAssignmentPayload = {
  congregationId?: unknown;
  meetingId?: unknown;
  assignmentData?: unknown;
  assignedByName?: unknown;
  requestId?: unknown;
  expectedActorUid?: unknown;
};

type UpdateMeetingAssignmentPayload = {
  congregationId?: unknown;
  meetingId?: unknown;
  assignmentId?: unknown;
  assignmentData?: unknown;
};

type DeleteMeetingAssignmentPayload = {
  congregationId?: unknown;
  meetingId?: unknown;
  assignmentId?: unknown;
};

const ASSIGNMENT_PROTECTED_FIELDS = new Set([
  'createdBy', 'createdAt', 'updatedBy', 'updatedAt', 'congregationId', 'meetingId', 'creationFingerprint',
]);

const sanitizeAssignmentInput = (data: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(data).filter(([key]) => !ASSIGNMENT_PROTECTED_FIELDS.has(key.split('.')[0])));

/** La app envía las fechas como { seconds, nanoseconds }: guardadas así, ninguna consulta por fecha las encuentra. */
const assignmentDates = (data: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(['dueDate', 'date'].flatMap((key) => {
    const timestamp = toTimestamp(data[key]);
    return timestamp ? [[key, timestamp]] : [];
  }));

const meetingTypeOf = (meeting: Record<string, unknown>): 'midweek' | 'weekend' =>
  meeting.type === 'midweek' || meeting.meetingCategory === 'midweek' ? 'midweek' : 'weekend';

const assignmentCreationFingerprint = (data: Record<string, unknown>, assignedByName: string) =>
  createHash('sha256').update(JSON.stringify({ data, assignedByName }, (_key, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)));
  })).digest('hex');

const parseAssignmentRequestId = (value: unknown): string => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9]{20}$/.test(value)) {
    throw new HttpsError('invalid-argument', 'El identificador de la solicitud no es válido.');
  }
  return value;
};

const assignmentRequestKey = (uid: string, requestId: string): string =>
  createHash('sha256').update(JSON.stringify([uid, requestId])).digest('hex');

const normalizeText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const normalizeRole = (value: unknown): UserRole | undefined => {
  if (value === 'admin' || value === 'supervisor' || value === 'user') {
    return value;
  }

  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'admin' || normalized === 'administrador') {
    return 'admin';
  }
  if (normalized === 'supervisor') {
    return 'supervisor';
  }
  if (normalized === 'user' || normalized === 'usuario') {
    return 'user';
  }

  return undefined;
};

const normalizeIsActive = (data: Record<string, unknown>): boolean => {
  if (typeof data.isActive === 'boolean') {
    return data.isActive;
  }

  if (typeof data.active === 'boolean') {
    return data.active;
  }

  const status = normalizeText(data.status)?.toLowerCase();
  if (status === 'active' || status === 'activo') {
    return true;
  }
  if (
    status === 'inactive' ||
    status === 'inactivo' ||
    status === 'suspended' ||
    status === 'suspendido'
  ) {
    return false;
  }

  return false;
};

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  return value as Record<string, unknown>;
};

const toStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => normalizeText(item))
    .filter((item): item is string => Boolean(item));
};

const toServiceAssignments = (value: unknown): ServiceAssignment[] => {
  if (!Array.isArray(value)) return [];

  return value.reduce<ServiceAssignment[]>((items, item) => {
    const record = asRecord(item);
    const position = normalizeText(record?.position);
    if (!position) return items;

    items.push({
      position,
      department: normalizeText(record?.department),
    });
    return items;
  }, []);
};

const hasServiceAssignment = (
  user: Pick<RequesterProfile, 'servicePosition' | 'serviceDepartment' | 'serviceAssignments'>,
  position: string,
  department: string
): boolean =>
  (
    user.servicePosition === position &&
    user.serviceDepartment === department
  ) ||
  user.serviceAssignments?.some(
    (assignment) =>
      assignment.position === position &&
      assignment.department === department
  ) === true;

export const isMeetingsManager = (requester: RequesterProfile): boolean =>
  requester.role === 'admin' ||
  hasPermission(requester, 'reuniones', 'manage') ||
  (
    hasPermission(requester, 'reuniones', 'create') &&
    hasPermission(requester, 'reuniones', 'edit')
  ) ||
  hasServiceAssignment(requester, 'encargado', 'reuniones');

export const isAssignmentsManager = (requester: RequesterProfile): boolean =>
  requester.role === 'admin' ||
  hasPermission(requester, 'asignaciones', 'manage') ||
  (
    hasPermission(requester, 'asignaciones', 'create') &&
    hasPermission(requester, 'asignaciones', 'edit')
  ) ||
  hasServiceAssignment(requester, 'encargado', 'discursos') ||
  hasServiceAssignment(requester, 'encargado', 'acomodadores_microfonos');

// Espejo de canAssignMeetingParts en src/utils/permissions/permissions.ts.
const canAssignMeetingParts = (requester: RequesterProfile): boolean =>
  isAssignmentsManager(requester) || hasServiceAssignment(requester, 'encargado', 'reuniones');

const toCleaningMode = (value: unknown): 'none' | 'selected' | 'all' => {
  if (value === 'selected' || value === 'all') return value;
  return 'none';
};

const toCleaningGroups = (value: unknown): { id: string; name: string }[] => {
  if (!Array.isArray(value)) return [];

  const byId = new Map<string, { id: string; name: string }>();
  value.forEach((item) => {
    const record = asRecord(item);
    const id = normalizeText(record?.id);
    if (!id) return;

    byId.set(id, {
      id,
      name: normalizeText(record?.name) ?? 'Grupo de limpieza',
    });
  });

  return Array.from(byId.values());
};

const toTimestamp = (value: unknown): Timestamp | undefined => {
  if (value instanceof Timestamp) {
    return value;
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return Timestamp.fromDate(value);
  }

  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return Timestamp.fromMillis(value);
  }

  const raw = asRecord(value);
  if (!raw) return undefined;

  const toDate = raw.toDate;
  if (typeof toDate === 'function') {
    const parsed = (toDate as () => Date)();
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }

  if (typeof raw.seconds === 'number' && typeof raw.nanoseconds === 'number') {
    return new Timestamp(raw.seconds, raw.nanoseconds);
  }

  return undefined;
};

// Recorrerlos con Object.entries() los destruye: los centinelas de FieldValue
// no exponen propiedades enumerables propias y se convierten en {}.
const isFirestoreNativeValue = (value: object): boolean =>
  value instanceof Timestamp ||
  value instanceof FieldValue ||
  value instanceof DocumentReference ||
  value instanceof GeoPoint ||
  value instanceof Buffer ||
  value instanceof Date;

const sanitizeForFirestore = (value: unknown): unknown => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value === 'object' && isFirestoreNativeValue(value)) {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeForFirestore(item))
      .filter((item) => item !== undefined);
  }

  if (typeof value === 'object') {
    const plain = asRecord(value);
    if (!plain) {
      return value;
    }

    const output: Record<string, unknown> = {};

    Object.entries(plain).forEach(([key, child]) => {
      const sanitized = sanitizeForFirestore(child);
      if (sanitized !== undefined) {
        output[key] = sanitized;
      }
    });

    return output;
  }

  return value;
};

export const __sanitizeForFirestoreForTests = sanitizeForFirestore;

const isPublicationStatus = (value: unknown): value is MeetingPublicationStatus =>
  value === 'draft' || value === 'awaiting_assignments' || value === 'published';

const normalizePublicationStatus = (value: unknown): MeetingPublicationStatus =>
  isPublicationStatus(value) ? value : 'draft';

const toOperationalMaxTimestamp = (): Timestamp => {
  const date = new Date();
  date.setMonth(date.getMonth() + 2);
  date.setHours(23, 59, 59, 999);
  return Timestamp.fromDate(date);
};

export const buildMeetingDocId = (
  meetingType: MeetingProgramKind,
  meetingDate: Timestamp
): string => {
  const date = meetingDate.toDate();
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${meetingType}_${year}-${month}-${day}`;
};

const assertWithinOperationalWindow = (range: {
  startDate: Timestamp;
  endDate: Timestamp;
}): void => {
  if (range.endDate.toMillis() < toStartOfTodayTimestamp().toMillis()) {
    throw new HttpsError(
      'failed-precondition',
      'No se pueden guardar reuniones con fechas que ya pasaron.'
    );
  }

  if (range.startDate.toMillis() > toOperationalMaxTimestamp().toMillis()) {
    throw new HttpsError(
      'failed-precondition',
      'Solo se pueden programar reuniones dentro de los proximos 2 meses.'
    );
  }
};

const buildMeetingSearchableText = (params: {
  title: string;
  description?: string;
  sections: ReturnType<typeof normalizeMeetingSectionsFromDoc>;
}): string => {
  const parts: string[] = [params.title, params.description ?? ''];

  params.sections.forEach((section) => {
    parts.push(section.title);
    section.assignments.forEach((assignment) => {
      parts.push(assignment.title);
      assignment.assignees.forEach((assignee) => {
        parts.push(assignee.assigneeNameSnapshot ?? '');
      });
    });
  });

  return parts.join(' ').toLowerCase().replace(/\s+/g, ' ').trim();
};

const parseCongregationId = (value: unknown): string => {
  const congregationId = normalizeText(value);
  if (!congregationId || congregationId.includes('/')) {
    throw new HttpsError('invalid-argument', 'congregationId es obligatorio.');
  }

  return congregationId;
};

const parseMeetingId = (value: unknown): string => {
  const meetingId = normalizeText(value);
  if (!meetingId || meetingId.includes('/')) {
    throw new HttpsError('invalid-argument', 'meetingId es obligatorio.');
  }

  return meetingId;
};

const parseMeetingData = (value: unknown): Record<string, unknown> => {
  const meetingData = asRecord(value);
  if (!meetingData) {
    throw new HttpsError('invalid-argument', 'meetingData es obligatorio.');
  }

  return meetingData;
};

const parseAssignmentData = (value: unknown): Record<string, unknown> => {
  const assignmentData = asRecord(value);
  if (!assignmentData) {
    throw new HttpsError('invalid-argument', 'assignmentData es obligatorio.');
  }

  return assignmentData;
};

export const getRequesterProfile = async (uid: string): Promise<RequesterProfile> => {
  const snap = await adminDb.collection('users').doc(uid).get();

  if (!snap.exists) {
    throw new HttpsError('permission-denied', 'No existe perfil del usuario autenticado.');
  }

  const data = snap.data() as Record<string, unknown>;
  const role = normalizeRole(data.role);
  const congregationId = normalizeText(data.congregationId);
  const isActive = normalizeIsActive(data);

  if (!role || !congregationId) {
    throw new HttpsError('permission-denied', 'Perfil de usuario invalido.');
  }

  return {
    role,
    isActive,
    congregationId,
    displayName: normalizeText(data.displayName),
    email: normalizeText(data.email),
    servicePosition: normalizeText(data.servicePosition),
    serviceDepartment: normalizeText(data.serviceDepartment),
    serviceAssignments: toServiceAssignments(data.serviceAssignments),
    permissions: parsePermissions(data.permissions, { strict: false }),
    derivedPermissions: parsePermissions(data.derivedPermissions, { strict: false }),
  };
};

const assertMeetingManager = (params: {
  requester: RequesterProfile;
  congregationId: string;
}) => {
  if (!params.requester.isActive) {
    throw new HttpsError('permission-denied', 'Tu usuario esta inactivo.');
  }

  if (!isMeetingsManager(params.requester)) {
    throw new HttpsError(
      'permission-denied',
      'Solo admin, supervisor o encargado de reuniones pueden crear, editar o eliminar reuniones.'
    );
  }

  if (params.requester.congregationId !== params.congregationId) {
    throw new HttpsError('permission-denied', 'No puedes gestionar reuniones de otra congregacion.');
  }
};

const assertAssignmentsManager = (params: {
  requester: RequesterProfile;
  congregationId: string;
  canManage?: (requester: RequesterProfile) => boolean;
}) => {
  if (!params.requester.isActive) {
    throw new HttpsError('permission-denied', 'Tu usuario esta inactivo.');
  }
  if (!(params.canManage ?? isAssignmentsManager)(params.requester)) {
    throw new HttpsError(
      'permission-denied',
      'No tienes permisos para gestionar asignaciones.'
    );
  }
  if (params.requester.congregationId !== params.congregationId) {
    throw new HttpsError('permission-denied', 'No puedes gestionar asignaciones de otra congregacion.');
  }
};

const assertMeetingReadyForAssignments = (
  meetingData: Record<string, unknown>
): void => {
  const status = normalizePublicationStatus(meetingData.publicationStatus);
  if (status !== 'awaiting_assignments' && status !== 'published') {
    throw new HttpsError(
      'failed-precondition',
      'La reunion aun no esta lista para asignaciones.'
    );
  }
};

const assertNoOutgoingTalkConflictForUser = async (params: {
  congregationId: string;
  userId?: string;
  assignmentDate?: Timestamp;
  transaction?: Transaction;
}) => {
  const userId = normalizeText(params.userId);
  if (!userId || userId.startsWith('manual:') || !params.assignmentDate) return;

  const weekStartDate = getWeekStartKeyFromTimestamp(params.assignmentDate);
  const query = adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection('outgoingTalks')
    .where('speakerUserId', '==', userId)
    .where('status', '==', 'scheduled')
    .where('weekStartDate', '==', weekStartDate)
    .limit(1);
  const snapshot = await (params.transaction ? params.transaction.get(query) : query.get());

  if (!snapshot.empty) {
    const data = snapshot.docs[0].data() as Record<string, unknown>;
    throw new HttpsError(
      'failed-precondition',
      `${normalizeText(data.speakerName) ?? userId} no esta disponible: salida a discursar esta semana.`
    );
  }
};

const toMeetingRangeFromData = (data: Record<string, unknown>): {
  meetingType: MeetingProgramKind;
  startDate: Timestamp;
  endDate: Timestamp;
} => {
  const meetingType = resolveMeetingType(data);
  const now = Timestamp.now();
  const startDate = toTimestamp(data.startDate) ?? resolveMeetingDate(data) ?? now;
  const endDate = toTimestamp(data.endDate) ?? startDate;

  return {
    meetingType,
    startDate,
    endDate,
  };
};

const toStartOfTodayTimestamp = (): Timestamp => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Timestamp.fromDate(today);
};

const rangesOverlap = (params: {
  leftStart: Timestamp;
  leftEnd: Timestamp;
  rightStart: Timestamp;
  rightEnd: Timestamp;
}): boolean =>
  params.leftStart.toMillis() <= params.rightEnd.toMillis() &&
  params.rightStart.toMillis() <= params.leftEnd.toMillis();

const formatShortDate = (value: Timestamp): string =>
  value.toDate().toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

const formatDateKey = (value: Date): string =>
  `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;

export const getWeekStartKeyFromTimestamp = (value: Timestamp): string => {
  const date = value.toDate();
  date.setHours(0, 0, 0, 0);
  const day = date.getDay();
  const shift = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + shift);
  return formatDateKey(date);
};

const resolveErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
};

const assertNoMeetingConflict = async (params: {
  congregationId: string;
  range: { meetingType: MeetingProgramKind; startDate: Timestamp; endDate: Timestamp };
  excludeMeetingId?: string;
  transaction?: FirebaseFirestore.Transaction;
}) => {
  const meetingsRef = adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection('meetings');

  const read = (query: FirebaseFirestore.Query) =>
    params.transaction ? params.transaction.get(query) : query.get();

  const [byMeetingDate, byStartDate, overlapSnapshot] = await Promise.all([
    read(meetingsRef
      .where('meetingDate', '>=', params.range.startDate)
      .where('meetingDate', '<=', params.range.endDate)
      .limit(120)),
    read(meetingsRef
      .where('startDate', '>=', params.range.startDate)
      .where('startDate', '<=', params.range.endDate)
      .limit(120)),
    read(meetingsRef
      .where('startDate', '<=', params.range.endDate)
      .where('endDate', '>=', params.range.startDate)
      .orderBy('endDate', 'asc')
      .orderBy('startDate', 'asc')
      .limit(120)).catch((error: unknown) => {
        // FAILED_PRECONDITION is returned when the optional composite index is missing.
        // Leave transaction contention errors visible so Firestore can retry.
        if (params.transaction && (error as { code?: unknown } | null)?.code !== 9) {
          throw error;
        }
        logger.warn(
          'No se pudo ejecutar consulta de traslape por rango; usando validacion de compatibilidad.',
          { congregationId: params.congregationId, error: resolveErrorMessage(error) }
        );
        return null;
      }),
  ]);

  const byId = new Map<string, Record<string, unknown>>();
  const candidateDocs = overlapSnapshot
    ? [...overlapSnapshot.docs, ...byMeetingDate.docs, ...byStartDate.docs]
    : [...byMeetingDate.docs, ...byStartDate.docs];
  candidateDocs.forEach((docSnap) => {
    byId.set(docSnap.id, docSnap.data() as Record<string, unknown>);
  });

  const conflict = Array.from(byId.entries()).find(([docId, raw]) => {
    if (params.excludeMeetingId && docId === params.excludeMeetingId) {
      return false;
    }

    if (resolveMeetingType(raw) !== params.range.meetingType) {
      return false;
    }

    const currentStart = toTimestamp(raw.startDate) ?? resolveMeetingDate(raw);
    const currentEnd = toTimestamp(raw.endDate) ?? currentStart;

    if (!currentStart || !currentEnd) {
      return false;
    }

    return rangesOverlap({
      leftStart: params.range.startDate,
      leftEnd: params.range.endDate,
      rightStart: currentStart,
      rightEnd: currentEnd,
    });
  });

  if (conflict) {
    throw new HttpsError(
      'already-exists',
      `Ya existe una reunion de ${
        params.range.meetingType === 'midweek' ? 'entre semana' : 'fin de semana'
      } para ese rango (${formatShortDate(params.range.startDate)} al ${formatShortDate(
        params.range.endDate
      )}).`
    );
  }
};

const assertNoOutgoingTalkAssignmentConflict = async (params: {
  congregationId: string;
  meetingData: Record<string, unknown>;
}) => {
  if (resolveMeetingType(params.meetingData) !== 'weekend') return;

  const sections = normalizeMeetingSectionsFromDoc(params.meetingData);
  const chairmanUserId = normalizeText(params.meetingData.chairmanUserId);
  const assignedUserIds = Array.from(new Set([
    ...buildAssignedUserIdsFromSections(sections),
    ...(chairmanUserId ? [chairmanUserId] : []),
  ]));
  if (assignedUserIds.length === 0) return;

  const meetingDate =
    resolveMeetingDate(params.meetingData) ??
    toTimestamp(params.meetingData.startDate) ??
    Timestamp.now();
  const weekStartDate = getWeekStartKeyFromTimestamp(meetingDate);

  const snapshot = await adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection('outgoingTalks')
    .where('status', '==', 'scheduled')
    .where('weekStartDate', '==', weekStartDate)
    .limit(100)
    .get();

  const blockedByUserId = new Map<string, string>();
  snapshot.docs.forEach((docSnap) => {
    const data = docSnap.data() as Record<string, unknown>;
    const speakerUserId = normalizeText(data.speakerUserId);
    if (!speakerUserId) return;
    blockedByUserId.set(
      speakerUserId,
      normalizeText(data.speakerName) ?? speakerUserId
    );
  });

  const conflict = assignedUserIds.find((userId) => blockedByUserId.has(userId));
  if (conflict) {
    const dateKey = formatDateKey(meetingDate.toDate());
    throw new HttpsError(
      'failed-precondition',
      `${blockedByUserId.get(conflict) ?? conflict} no esta disponible el fin de semana de ${dateKey}: salida a discursar esta semana.`
    );
  }
};

/**
 * Solo revisa a quien se agrega: una ausencia registrada despues no debe impedir
 * corregir otras partes de la misma reunion.
 */
const assertNewAssigneesAvailable = async (params: {
  congregationId: string;
  meetingData: Record<string, unknown>;
  currentSections: NormalizedMeetingSection[];
  sections: NormalizedMeetingSection[];
}): Promise<void> => {
  const meetingDate = resolveMeetingDate(params.meetingData) ?? toTimestamp(params.meetingData.startDate);
  if (!meetingDate) return;

  const date = formatDateKey(meetingDate.toDate());
  const current = new Set(buildAssignedUserIdsFromSections(params.currentSections));
  const added = new Set(buildAssignedUserIdsFromSections(params.sections).filter((uid) => !current.has(uid)));
  const names = new Map(params.sections.flatMap((section) => section.assignments).flatMap((assignment) =>
    assignment.assignees.map((assignee) => [assignee.assigneeUserId, assignee.assigneeNameSnapshot] as const)));

  await assertAvailable(
    undefined,
    adminDb.collection('congregations').doc(params.congregationId),
    [...added].map((uid) => ({ uid, date, name: names.get(uid) ?? 'La persona' }))
  );
};

/** Quien dirige cada parte reservada a ancianos y siervos ministeriales; el segundo participante no dirige. */
const collectReservedPartLeaders = (sections: NormalizedMeetingSection[]) =>
  sections.filter((section) => section.isEnabled).flatMap((section) => section.assignments.flatMap((assignment) => {
    const part = resolveMeetingPart(assignment);
    const [leader] = assignment.assignees;
    return part && requiresElderOrServant(part) && leader?.assigneeUserId
      ? [{ key: `${part}/${leader.assigneeUserId}`, uid: leader.assigneeUserId, name: leader.assigneeNameSnapshot, title: assignment.title }]
      : [];
  }));

/** Como las ausencias, solo revisa a quien se agrega: lo ya guardado no impide corregir otras partes. */
const assertNewLeadersAppointed = async (params: {
  congregationId: string;
  currentSections: NormalizedMeetingSection[];
  sections: NormalizedMeetingSection[];
}): Promise<void> => {
  const current = new Set(collectReservedPartLeaders(params.currentSections).map(({ key }) => key));
  const added = collectReservedPartLeaders(params.sections).filter(({ key }) => !current.has(key));
  if (added.length === 0) return;

  const uids = [...new Set(added.map(({ uid }) => uid))];
  const profiles = await adminDb.getAll(...uids.map((uid) => adminDb.collection('users').doc(uid)));
  const appointed = new Set(profiles.filter((profile) =>
    profile.get('congregationId') === params.congregationId && isElderOrServant(profile.data() ?? {})
  ).map((profile) => profile.id));
  const rejected = added.find(({ uid }) => !appointed.has(uid));
  if (rejected) {
    throw new HttpsError(
      'failed-precondition',
      `${rejected.name ?? 'La persona'} no puede dirigir "${rejected.title}": se requiere anciano o siervo ministerial.`
    );
  }
};

const buildMeetingWritePayload = (params: {
  meetingData: Record<string, unknown>;
  requesterUid: string;
  requesterName: string;
  isCreate: boolean;
}): Record<string, unknown> => {
  const meetingType = resolveMeetingType(params.meetingData);
  const meetingCategory = meetingType === 'midweek' ? 'midweek' : 'weekend';
  const normalizedSections = normalizeMeetingSectionsFromDoc(params.meetingData);
  const sections = params.isCreate
    ? normalizedSections.map((section) => ({
        ...section,
        assignments: section.assignments.map((assignment) => ({
          ...assignment,
          assignees: [],
        })),
      }))
    : normalizedSections;
  const assignedUserIds = buildAssignedUserIdsFromSections(sections);
  const startDate = toTimestamp(params.meetingData.startDate);
  const endDate = toTimestamp(params.meetingData.endDate);
  const resolvedMeetingDate = resolveMeetingDate(params.meetingData);
  const now = Timestamp.now();
  const effectiveStartDate = startDate ?? resolvedMeetingDate ?? now;
  const effectiveMeetingDate = resolvedMeetingDate ?? effectiveStartDate;
  const effectiveEndDate = endDate ?? effectiveMeetingDate;
  const attendees = Array.from(
    new Set([params.requesterUid, ...toStringArray(params.meetingData.attendees)])
  );

  const title =
    normalizeText(params.meetingData.title) ??
    (meetingType === 'midweek'
      ? 'Reunion Vida y Ministerio Cristianos'
      : 'Reunion del fin de semana');
  const description = normalizeText(params.meetingData.description);

  const basePayload = sanitizeForFirestore({
    title,
    description,
    type: meetingType,
    meetingCategory,
    publicationStatus: normalizePublicationStatus(params.meetingData.publicationStatus),
    weekLabel: normalizeText(params.meetingData.weekLabel),
    bibleReading: normalizeText(params.meetingData.bibleReading),
    startDate: effectiveStartDate,
    endDate: effectiveEndDate,
    meetingDate: effectiveMeetingDate,
    publishedAt: toTimestamp(params.meetingData.publishedAt),
    location: normalizeText(params.meetingData.location),
    meetingUrl: normalizeText(params.meetingData.meetingUrl),
    zoomMeetingId: normalizeText(params.meetingData.zoomMeetingId),
    zoomPasscode: normalizeText(params.meetingData.zoomPasscode),
    attendees,
    attendeeNames: toStringArray(params.meetingData.attendeeNames),
    notes: normalizeText(params.meetingData.notes),
    openingSong: normalizeText(params.meetingData.openingSong),
    openingPrayer: normalizeText(params.meetingData.openingPrayer),
    middleSong: normalizeText(params.meetingData.middleSong),
    closingSong: normalizeText(params.meetingData.closingSong),
    closingPrayer: normalizeText(params.meetingData.closingPrayer),
    chairman: normalizeText(params.meetingData.chairman),
    chairmanUserId: normalizeText(params.meetingData.chairmanUserId),
    sections: toFirestoreSectionsPayload(sections),
    assignedUserIds,
    cleaningAssignmentMode: toCleaningMode(params.meetingData.cleaningAssignmentMode),
    cleaningGroupIds: toStringArray(params.meetingData.cleaningGroupIds),
    cleaningGroupNames: toStringArray(params.meetingData.cleaningGroupNames),
    searchableText:
      normalizeText(params.meetingData.searchableText) ??
      buildMeetingSearchableText({
        title,
        description,
        sections,
      }),
    midweekSections:
      meetingType === 'midweek' && Array.isArray(params.meetingData.midweekSections)
        ? params.meetingData.midweekSections
        : null,
    organizerUid: normalizeText(params.meetingData.organizerUid) ?? params.requesterUid,
    organizerName: normalizeText(params.meetingData.organizerName) ?? params.requesterName,
    createdBy: params.isCreate
      ? params.requesterUid
      : normalizeText(params.meetingData.createdBy),
    updatedBy: params.requesterUid,
  }) as Record<string, unknown>;

  if (params.isCreate) {
    return {
      ...basePayload,
      cleaningSyncPending: basePayload.cleaningAssignmentMode !== 'none',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
  }

  return {
    ...basePayload,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: params.requesterUid,
  };
};

const MIDWEEK_DETAIL_KEYS = [
  'bibleReading', 'openingSong', 'openingPrayer', 'middleSong', 'closingSong', 'closingPrayer',
] as const;

/** Un campo que llega vacío se borra; sin esto la reunión conservaría el valor anterior. */
const clearedMidweekDetails = (
  current: Record<string, unknown>, requested: Record<string, unknown>
): Record<string, FieldValue> => Object.fromEntries(
  MIDWEEK_DETAIL_KEYS
    .filter((key) => key in current && key in requested && !normalizeText(requested[key]))
    .map((key) => [key, FieldValue.delete()])
);

const preserveAssignmentNotificationMarkers = (
  currentSections: ReturnType<typeof normalizeMeetingSectionsFromDoc>,
  nextSections: ReturnType<typeof normalizeMeetingSectionsFromDoc>
): ReturnType<typeof normalizeMeetingSectionsFromDoc> => {
  const currentByTarget = new Map<string, typeof currentSections[number]['assignments'][number]['assignees'][number]>();
  currentSections.forEach((section) => {
    section.assignments.forEach((assignment) => {
      assignment.assignees.forEach((assignee) => {
        const identity = assignee.assigneeUserId ?? assignee.specialRoleKey ?? assignee.id;
        currentByTarget.set(`${assignment.assignmentKey}:${identity}`, assignee);
      });
    });
  });

  return nextSections.map((section) => ({
    ...section,
    assignments: section.assignments.map((assignment) => ({
      ...assignment,
      assignees: assignment.assignees.map((assignee) => {
        const identity = assignee.assigneeUserId ?? assignee.specialRoleKey ?? assignee.id;
        const current = currentByTarget.get(`${assignment.assignmentKey}:${identity}`);
        return {
          ...assignee,
          ...(current?.publishNotificationSentAt
            ? { publishNotificationSentAt: current.publishNotificationSentAt }
            : {}),
          ...(current?.reminderSentAt ? { reminderSentAt: current.reminderSentAt } : {}),
        };
      }),
    })),
  }));
};

export const createMeetingByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ meetingId: string }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = request.data as CreateMeetingByManagerPayload;
    const congregationId = parseCongregationId(payload.congregationId);
    const meetingData = parseMeetingData(payload.meetingData);
    const requesterUid = request.auth.uid;
    const requester = await getRequesterProfile(requesterUid);

    assertMeetingManager({ requester, congregationId });
    await assertAdministrativeBillingAccess(congregationId);
    const meetingRange = toMeetingRangeFromData(meetingData);

    assertWithinOperationalWindow(meetingRange);

    await assertNoOutgoingTalkAssignmentConflict({
      congregationId,
      meetingData,
    });

    const meetingPayload = buildMeetingWritePayload({
      meetingData,
      requesterUid: request.auth.uid,
      requesterName:
        requester.displayName ?? requester.email ?? 'Usuario',
      isCreate: true,
    });

    const docId = buildMeetingDocId(meetingRange.meetingType, meetingRange.startDate);
    const ref = adminDb
      .collection('congregations')
      .doc(congregationId)
      .collection('meetings')
      .doc(docId);

    await adminDb.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) {
        throw new HttpsError(
          'already-exists',
          `Ya existe una reunion de ${
            meetingRange.meetingType === 'midweek' ? 'entre semana' : 'fin de semana'
          } para esa fecha.`
        );
      }
      await assertNoMeetingConflict({ congregationId, range: meetingRange, transaction });
      transaction.create(ref, meetingPayload);
    });

    return { meetingId: ref.id };
  }
);

export const updateMeetingByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = request.data as UpdateMeetingByManagerPayload;
    const congregationId = parseCongregationId(payload.congregationId);
    const meetingId = parseMeetingId(payload.meetingId);
    const meetingData = parseMeetingData(payload.meetingData);
    const requester = await getRequesterProfile(request.auth.uid);
    const scope = payload.scope === 'assignments' ? 'assignments' : 'meeting';

    if (scope === 'assignments') {
      assertAssignmentsManager({ requester, congregationId, canManage: canAssignMeetingParts });
    } else {
      assertMeetingManager({ requester, congregationId });
    }
    await assertAdministrativeBillingAccess(congregationId);

    const meetingRef = adminDb
      .collection('congregations')
      .doc(congregationId)
      .collection('meetings')
      .doc(meetingId);

    const meetingSnap = await meetingRef.get();
    if (!meetingSnap.exists) {
      throw new HttpsError('not-found', 'Reunion no encontrada.');
    }

    assertMeetingVersion(meetingSnap, payload.expectedUpdatedAt);
    const currentMeetingData = meetingSnap.data() as Record<string, unknown>;
    const savedSections = normalizeMeetingSectionsFromDoc(currentMeetingData);
    const verifyPartLimits = (
      meetingDate: Timestamp | undefined, currentSections: NormalizedMeetingSection[], sections: NormalizedMeetingSection[]
    ) => meetingDate && ((transaction: Transaction) => assertMeetingPartLimits(transaction, {
      congregation: meetingRef.parent.parent!, meetingId, currentSections, sections,
      currentDate: resolveMeetingDate(currentMeetingData)?.toDate(), meetingDate: meetingDate.toDate(),
    }));

    if (scope === 'assignments') {
      assertMeetingReadyForAssignments(currentMeetingData);
      if (!Array.isArray(meetingData.sections)) {
        throw new HttpsError('invalid-argument', 'sections es obligatorio para asignaciones.');
      }

      const currentSections = savedSections;
      const requestedSections = normalizeMeetingSectionsFromDoc({
        ...currentMeetingData,
        sections: meetingData.sections,
      });
      const sections = preserveAssignmentNotificationMarkers(
        currentSections,
        requestedSections
      );
      const assignmentMeetingData = {
        ...currentMeetingData,
        sections: toFirestoreSectionsPayload(sections),
      };

      await assertNoOutgoingTalkAssignmentConflict({
        congregationId,
        meetingData: assignmentMeetingData,
      });
      await assertNewAssigneesAvailable({
        congregationId,
        meetingData: currentMeetingData,
        currentSections,
        sections,
      });
      await assertNewLeadersAppointed({ congregationId, currentSections, sections });
      await assertPublishedPostsKept({ congregationId, meetingId, currentSections, sections });

      await updateMeetingFromSnapshot(meetingSnap, {
        sections: toFirestoreSectionsPayload(sections),
        assignedUserIds: buildAssignedUserIdsFromSections(sections),
        searchableText: buildMeetingSearchableText({
          title: normalizeText(currentMeetingData.title) ?? 'Reunion',
          description: normalizeText(currentMeetingData.description),
          sections,
        }),
        publicationStatus:
          normalizePublicationStatus(currentMeetingData.publicationStatus) === 'published'
            ? 'awaiting_assignments'
            : normalizePublicationStatus(currentMeetingData.publicationStatus),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth.uid,
      }, verifyPartLimits(resolveMeetingDate(currentMeetingData), currentSections, sections));
      return { ok: true };
    }

    const currentPublicationStatus = normalizePublicationStatus(
      currentMeetingData.publicationStatus
    );
    const requestedPublicationStatus = isPublicationStatus(meetingData.publicationStatus)
      ? meetingData.publicationStatus
      : currentPublicationStatus;
    const nextPublicationStatus =
      currentPublicationStatus === 'published' ||
      (currentPublicationStatus === 'draft' && requestedPublicationStatus === 'awaiting_assignments')
        ? 'awaiting_assignments'
        : currentPublicationStatus;
    const mergedMeetingData = {
      ...currentMeetingData,
      ...meetingData,
      // El editor de reuniones no es propietario de personas ni de la publicacion final.
      sections: currentMeetingData.sections,
      assignedUserIds: currentMeetingData.assignedUserIds,
      publishedAt: currentMeetingData.publishedAt,
      publicationStatus: nextPublicationStatus,
    };
    const mergedRange = toMeetingRangeFromData(mergedMeetingData);

    assertWithinOperationalWindow(mergedRange);

    await assertNoMeetingConflict({
      congregationId,
      range: mergedRange,
      excludeMeetingId: meetingId,
    });

    await assertNoOutgoingTalkAssignmentConflict({
      congregationId,
      meetingData: mergedMeetingData,
    });

    const updatePayload = buildMeetingWritePayload({
      meetingData: mergedMeetingData,
      requesterUid: request.auth.uid,
      requesterName:
        requester.displayName ?? requester.email ?? 'Usuario',
      isCreate: false,
    });

    const cleaningChanged = ['cleaningAssignmentMode', 'cleaningGroupIds', 'cleaningGroupNames']
      .some((key) => JSON.stringify(currentMeetingData[key]) !== JSON.stringify(updatePayload[key]));
    const hasCleaningPlan = updatePayload.cleaningAssignmentMode !== 'none';
    const cleaningDetailsChanged = ['title', 'meetingDate'].some(
      (key) => JSON.stringify(currentMeetingData[key]) !== JSON.stringify(updatePayload[key])
    );
    await updateMeetingFromSnapshot(meetingSnap, {
      ...updatePayload,
      ...clearedMidweekDetails(currentMeetingData, meetingData),
      cleaningSyncPending: currentMeetingData.cleaningSyncPending === true ||
        cleaningChanged || (hasCleaningPlan && cleaningDetailsChanged),
    }, verifyPartLimits(resolveMeetingDate(mergedMeetingData), savedSections, savedSections));

    return { ok: true };
  }
);

const syncMeetingCleaning = async (
  request: CallableRequest<SyncMeetingCleaningAssignmentsPayload>,
  useSavedPlan: boolean,
): Promise<{ ok: true }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = request.data;
    const congregationId = parseCongregationId(payload.congregationId);
    const meetingId = parseMeetingId(payload.meetingId);
    const requesterUid = request.auth.uid;
    const requester = await getRequesterProfile(requesterUid);

    assertMeetingManager({ requester, congregationId });
    await assertAdministrativeBillingAccess(congregationId);

    const meetingRef = adminDb
      .collection('congregations')
      .doc(congregationId)
      .collection('meetings')
      .doc(meetingId);
    await adminDb.runTransaction(async (transaction) => {
      const meetingSnap = await transaction.get(meetingRef);
      if (!meetingSnap.exists) {
        throw new HttpsError('not-found', 'Reunion no encontrada.');
      }

      const meetingData = meetingSnap.data() ?? {};
      if (useSavedPlan && meetingData.cleaningSyncPending !== true) return;

      const mode = toCleaningMode(useSavedPlan ? meetingData.cleaningAssignmentMode : payload.mode);
      const groupIds = toStringArray(meetingData.cleaningGroupIds);
      const groupNames = toStringArray(meetingData.cleaningGroupNames);
      const groups = mode === 'none' ? [] : toCleaningGroups(useSavedPlan
        ? groupIds.map((id, index) => ({ id, name: groupNames[index] ?? id }))
        : payload.groups);
      const meetingDate = (useSavedPlan ? undefined : toTimestamp(payload.meetingDate)) ?? resolveMeetingDate(meetingData);
      const meetingTitle = (useSavedPlan ? undefined : normalizeText(payload.meetingTitle)) ??
        normalizeText(meetingData.title) ?? 'Reunion';
      const assignedByName =
        normalizeText(payload.assignedByName) ??
        requester.displayName ??
        requester.email ??
        'Usuario';

      const assignmentsRef = meetingRef.collection('assignments');
      const existingSnap = await transaction.get(assignmentsRef.where('source', '==', 'meeting-cleaning'));
      const existingIds = new Set(existingSnap.docs.map((doc) => doc.id));
      const targetIds = new Set(groups.map((group) => `cleaning-${group.id}`));

      existingSnap.docs.forEach((docSnap) => {
        if (!targetIds.has(docSnap.id)) {
          transaction.delete(docSnap.ref);
        }
      });

      groups.forEach((group) => {
        const assignmentId = `cleaning-${group.id}`;
        const ref = assignmentsRef.doc(assignmentId);
        const isExisting = existingIds.has(assignmentId);

        transaction.set(
          ref,
          sanitizeForFirestore({
            congregationId,
            meetingId,
            source: 'meeting-cleaning',
            category: 'cleaning',
            type: 'cleaning',
            title: mode === 'all' ? `Limpieza general - ${group.name}` : `Limpieza - ${group.name}`,
            description: meetingTitle,
            notes: meetingTitle,
            priority: 'medium',
            cleaningGroupId: group.id,
            cleaningGroupName: group.name,
            assignedToGroupId: group.id,
            assignedToName: group.name,
            assignedByUid: requesterUid,
            assignedByName,
            updatedBy: requesterUid,
            dueDate: meetingDate,
            date: meetingDate,
            ...(isExisting ? {} : {
              createdBy: requesterUid,
              createdAt: FieldValue.serverTimestamp(),
              status: 'pending',
              assignedUsers: [],
            }),
            updatedAt: FieldValue.serverTimestamp(),
          }) as Record<string, unknown>,
          { merge: true }
        );
      });

      transaction.update(
        meetingRef,
        sanitizeForFirestore({
          cleaningAssignmentMode: mode,
          cleaningSyncPending: false,
          cleaningGroupIds: groups.map((group) => group.id),
          cleaningGroupNames: groups.map((group) => group.name),
          updatedAt: FieldValue.serverTimestamp(),
          updatedBy: requesterUid,
        }) as Record<string, unknown>
      );
    });
    return { ok: true };
};

export const syncMeetingCleaningAssignmentsByManager = onCall(
  { region: 'us-central1' },
  (request: CallableRequest<SyncMeetingCleaningAssignmentsPayload>) => syncMeetingCleaning(request, false)
);

export const retryMeetingCleaningSync = onCall(
  { region: 'us-central1' },
  (request: CallableRequest<SyncMeetingCleaningAssignmentsPayload>) => syncMeetingCleaning(request, true)
);

export const createMeetingAssignmentByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ assignmentId: string }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = request.data as CreateMeetingAssignmentPayload;
    if (payload.expectedActorUid !== undefined && payload.expectedActorUid !== request.auth.uid) {
      throw new HttpsError('permission-denied', 'La cuenta activa cambió.');
    }
    const congregationId = parseCongregationId(payload.congregationId);
    const meetingId = parseMeetingId(payload.meetingId);
    const assignmentData = sanitizeAssignmentInput(parseAssignmentData(payload.assignmentData));
    const uid = request.auth.uid;
    const requester = await getRequesterProfile(uid);
    assertAssignmentsManager({ requester, congregationId });
    await assertAdministrativeBillingAccess(congregationId);

    const meetingRef = adminDb.collection('congregations').doc(congregationId)
      .collection('meetings').doc(meetingId);
    const assignments = meetingRef.collection('assignments');
    const requestId = payload.requestId === undefined ? undefined : parseAssignmentRequestId(payload.requestId);
    const assignedByName = normalizeText(payload.assignedByName) ?? requester.displayName ?? requester.email ?? 'Usuario';
    const ref = requestId ? assignments.doc(assignmentRequestKey(uid, requestId)) : assignments.doc();
    const receiptRef = requestId ? meetingRef.collection('assignmentRequests').doc(ref.id) : undefined;
    const fingerprint = requestId ? assignmentCreationFingerprint(assignmentData, assignedByName) : undefined;
    const dueDate = toTimestamp(assignmentData.dueDate) ?? toTimestamp(assignmentData.date);

    await adminDb.runTransaction(async (transaction) => {
      if (fingerprint && receiptRef) {
        const receipt = await transaction.get(receiptRef);
        const existing = receipt.exists ? receipt : await transaction.get(ref);
        if (existing.exists) {
          if (existing.get('createdBy') !== uid || existing.get('creationFingerprint') !== fingerprint) {
            throw new HttpsError('already-exists', 'La solicitud ya guardó una asignación con otros datos.');
          }
          return;
        }
      }

      const meetingSnap = await transaction.get(meetingRef);
      if (!meetingSnap.exists) {
        throw new HttpsError('not-found', 'Reunion no encontrada.');
      }
      assertMeetingReadyForAssignments(meetingSnap.data() as Record<string, unknown>);
      await assertNoOutgoingTalkConflictForUser({
        congregationId,
        userId: normalizeText(assignmentData.assignedToUid),
        assignmentDate: dueDate,
        transaction,
      });

      transaction.create(ref, sanitizeForFirestore({
        ...assignmentData,
        ...assignmentDates(assignmentData),
        meetingType: meetingTypeOf(meetingSnap.data() as Record<string, unknown>),
        congregationId,
        meetingId,
        assignedByUid: uid,
        assignedByName,
        status: normalizeText(assignmentData.status) ?? 'pending',
        createdBy: uid,
        updatedBy: uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        ...(fingerprint ? { creationFingerprint: fingerprint } : {}),
      }) as Record<string, unknown>);
      if (receiptRef && fingerprint) {
        transaction.create(receiptRef, { createdBy: uid, creationFingerprint: fingerprint, createdAt: FieldValue.serverTimestamp() });
      }
    });

    return { assignmentId: ref.id };
  }
);

export const getMeetingAssignmentSaveStatus = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ saved: boolean; assignmentId?: string }> => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    const data = asRecord(request.data) ?? {};
    if (data.expectedActorUid !== undefined && data.expectedActorUid !== uid) {
      throw new HttpsError('permission-denied', 'La cuenta activa cambió.');
    }
    const congregationId = parseCongregationId(data.congregationId);
    const meetingId = parseMeetingId(data.meetingId);
    const requestId = parseAssignmentRequestId(data.requestId);
    assertAssignmentsManager({ requester: await getRequesterProfile(uid), congregationId });
    await assertCongregationAccess(congregationId);
    const meeting = adminDb.collection('congregations').doc(congregationId).collection('meetings').doc(meetingId);
    const assignmentId = assignmentRequestKey(uid, requestId);
    const receipt = await meeting.collection('assignmentRequests').doc(assignmentId).get();
    const original = receipt.exists ? receipt : await meeting.collection('assignments').doc(assignmentId).get();
    return original.get('createdBy') === uid ? { saved: true, assignmentId } : { saved: false };
  }
);

export const getMeetingWorkReview = onCall(
  { region: 'us-central1' },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    const data = asRecord(request.data) ?? {};
    const congregationId = parseCongregationId(data.congregationId);
    const meetingId = parseMeetingId(data.meetingId);
    const requester = await getRequesterProfile(uid);
    const reviewDuplicates = data.review === 'duplicates';
    if (reviewDuplicates || isAssignmentsManager(requester)) {
      assertAssignmentsManager({ requester, congregationId });
    } else {
      assertMeetingManager({ requester, congregationId });
    }
    await assertCongregationAccess(congregationId);

    const meeting = adminDb.collection('congregations').doc(congregationId).collection('meetings').doc(meetingId);
    const [logs, assignments] = await Promise.all([
      reviewDuplicates ? null : meeting.collection('changeLogs').orderBy('createdAt', 'desc').limit(20).get(),
      reviewDuplicates ? meeting.collection('assignments').limit(201).get() : null,
    ]);
    const matches = new Map<string, { id: string; title: string; target: string; day: string; status: string }[]>();
    const comparable = (value: string) => value.normalize('NFD').toLowerCase()
      .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    for (const assignment of assignments?.docs.slice(0, 200) ?? []) {
      const record = assignment.data();
      const title = normalizeText(record.title);
      const day = (toTimestamp(record.dueDate) ?? toTimestamp(record.date))?.toDate().toISOString().slice(0, 10);
      const groupId = normalizeText(record.assignedToGroupId) ?? normalizeText(record.cleaningGroupId);
      const personId = normalizeText(record.assignedToUid);
      const people = Array.isArray(record.assignedUsers) ? record.assignedUsers : [];
      const target = normalizeText(record.assignedToName) ?? normalizeText(record.cleaningGroupName) ??
        people.map((person) => normalizeText(asRecord(person)?.name)).filter(Boolean).join(', ');
      const identity = groupId ? ['group', groupId] : personId && !personId.startsWith('manual:') ? ['person', personId] :
        ['name', comparable(target)];
      if (!title || !comparable(title) || !day || !identity[1] || record.status === 'cancelled') continue;
      const key = JSON.stringify([comparable(title), comparable(normalizeText(record.category) ?? ''), day, identity]);
      const row = { id: assignment.id, title, target, day, status: normalizeText(record.status) ?? 'pending' };
      const group = matches.get(key);
      if (group) group.push(row);
      else matches.set(key, [row]);
    }

    return {
      history: (logs?.docs ?? []).map((log) => ({
        id: log.id,
        changedSections: log.get('changedSections'),
        sectionsTruncated: log.get('sectionsTruncated') === true,
        publicationChanged: log.get('publicationChanged') === true,
        detailsChanged: log.get('detailsChanged') === true,
        ownChange: log.get('changedBy') === uid,
        createdAt: (log.get('createdAt') as Timestamp).toMillis(),
      })),
      duplicates: Array.from(matches.values()).filter((group) => group.length > 1),
      assignmentsReviewed: Math.min(assignments?.size ?? 0, 200),
      assignmentsTruncated: (assignments?.size ?? 0) > 200,
    };
  }
);

export const updateMeetingAssignmentByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = request.data as UpdateMeetingAssignmentPayload;
    const congregationId = parseCongregationId(payload.congregationId);
    const meetingId = parseMeetingId(payload.meetingId);
    const assignmentId = parseMeetingId(payload.assignmentId);
    const assignmentData = sanitizeAssignmentInput(parseAssignmentData(payload.assignmentData));
    const requester = await getRequesterProfile(request.auth.uid);
    assertAssignmentsManager({ requester, congregationId });
    await assertAdministrativeBillingAccess(congregationId);

    const meetingRef = adminDb.collection('congregations').doc(congregationId)
      .collection('meetings').doc(meetingId);
    const meetingSnap = await meetingRef.get();
    if (!meetingSnap.exists) {
      throw new HttpsError('not-found', 'Reunion no encontrada.');
    }
    assertMeetingReadyForAssignments(meetingSnap.data() as Record<string, unknown>);

    const ref = adminDb
      .collection('congregations')
      .doc(congregationId)
      .collection('meetings')
      .doc(meetingId)
      .collection('assignments')
      .doc(assignmentId);
    const current = await ref.get();
    if (!current.exists) {
      throw new HttpsError('not-found', 'Asignacion no encontrada.');
    }

    const merged = {
      ...(current.data() as Record<string, unknown>),
      ...assignmentData,
    };
    const dueDate = toTimestamp(merged.dueDate) ?? toTimestamp(merged.date);
    await assertNoOutgoingTalkConflictForUser({
      congregationId,
      userId: normalizeText(merged.assignedToUid),
      assignmentDate: dueDate,
    });

    await ref.update(
      sanitizeForFirestore({
        ...assignmentData,
        ...assignmentDates(merged),
        meetingType: meetingTypeOf(meetingSnap.data() as Record<string, unknown>),
        congregationId,
        meetingId,
        updatedBy: request.auth.uid,
        updatedAt: FieldValue.serverTimestamp(),
        ...(assignmentData.status === 'completed'
          ? { completedAt: FieldValue.serverTimestamp() }
          : {}),
      }) as Record<string, unknown>
    );

    return { ok: true };
  }
);

export const deleteMeetingAssignmentByManager = onCall(
  {region: 'us-central1'},
  async (request): Promise<{ok: true; assignmentId: string; notificationsDeleted: number}> => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    const payload = request.data as DeleteMeetingAssignmentPayload;
    const congregationId = parseCongregationId(payload.congregationId);
    const meetingId = parseMeetingId(payload.meetingId);
    const assignmentId = parseMeetingId(payload.assignmentId);
    const requester = await getRequesterProfile(request.auth.uid);
    assertAssignmentsManager({requester, congregationId});
    await assertAdministrativeBillingAccess(congregationId);

    const congregationRef = adminDb.collection('congregations').doc(congregationId);
    const operationId = meetingAssignmentDeletionOperationId(meetingId, assignmentId);
    const auditRef = congregationRef.collection('changeLogs').doc(operationId);
    await auditRef.set({ action: 'meeting_assignment_deleted', meetingId, assignmentId, congregationId,
      performedBy: request.auth.uid, operationId, status: 'pending', createdAt: FieldValue.serverTimestamp() }, { merge: true });
    const meetingRef = congregationRef.collection('meetings').doc(meetingId);
    const assignmentRef = meetingRef.collection('assignments').doc(assignmentId);
    const [meetingSnap, assignmentSnap] = await Promise.all([meetingRef.get(), assignmentRef.get()]);
    if (!meetingSnap.exists) throw new HttpsError('not-found', 'Reunion no encontrada.');
    if (!assignmentSnap.exists) {
      await auditRef.set({ status: 'completed', completedAt: FieldValue.serverTimestamp() }, { merge: true });
      return {ok: true, assignmentId, notificationsDeleted: 0};
    }

    const notifications = await congregationRef.collection('notifications')
      .where('assignmentId', '==', assignmentId).get();
    const writer = adminDb.bulkWriter();
    const relatedNotifications = notifications.docs.filter((doc) => {
      const data = doc.data() as Record<string, unknown>;
      const metadata = asRecord(data.metadata);
      return normalizeText(data.meetingId) === meetingId || normalizeText(metadata?.meetingId) === meetingId;
    });
    relatedNotifications.forEach((doc) => writer.delete(doc.ref));
    writer.delete(assignmentRef);
    await writer.close();
    await auditRef.set({ status: 'completed', completedAt: FieldValue.serverTimestamp(), notificationsDeleted: relatedNotifications.length }, { merge: true });
    return {ok: true, assignmentId, notificationsDeleted: relatedNotifications.length};
  }
);

export const deleteMeetingByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = request.data as DeleteMeetingByManagerPayload;
    const congregationId = parseCongregationId(payload.congregationId);
    const meetingId = parseMeetingId(payload.meetingId);
    const requester = await getRequesterProfile(request.auth.uid);

    assertMeetingManager({ requester, congregationId });
    await assertAdministrativeBillingAccess(congregationId);

    const meetingRef = adminDb
      .collection('congregations')
      .doc(congregationId)
      .collection('meetings')
      .doc(meetingId);
    const operationId = meetingDeletionOperationId(meetingId);
    const auditRef = adminDb.collection('congregations').doc(congregationId).collection('changeLogs').doc(operationId);
    await auditRef.set({ action: 'meeting_deleted', meetingId, congregationId, performedBy: request.auth.uid,
      operationId, status: 'pending', createdAt: FieldValue.serverTimestamp() }, { merge: true });

    const meetingSnap = await meetingRef.get();
    if (!meetingSnap.exists) {
      await auditRef.set({ status: 'completed', completedAt: FieldValue.serverTimestamp() }, { merge: true });
      return {ok: true};
    }

    const notificationsRef = adminDb.collection('congregations').doc(congregationId).collection('notifications');
    const [metadataNotifications, directNotifications] = await Promise.all([
      notificationsRef.where('metadata.meetingId', '==', meetingId).get(),
      notificationsRef.where('meetingId', '==', meetingId).get(),
    ]);
    const writer = adminDb.bulkWriter();
    const notificationRefs = new Map([...metadataNotifications.docs, ...directNotifications.docs]
      .map((doc) => [doc.ref.path, doc.ref]));
    notificationRefs.forEach((ref) => writer.delete(ref));
    await writer.close();
    await adminDb.recursiveDelete(meetingRef);
    await auditRef.set({ status: 'completed', completedAt: FieldValue.serverTimestamp() }, { merge: true });

    return { ok: true };
  }
);
