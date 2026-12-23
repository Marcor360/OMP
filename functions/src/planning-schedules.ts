import { enforceParticipationLimits } from './planning-schedules/participation-limits.js';
import { assertAvailable, readUnavailability } from './planning-schedules/unavailability.js';
import { isUnavailableOn, readUnavailablePeriods } from './shared/unavailability.js';
import { meetingStartMinute, programReservations, participationAllows, readParticipation } from './shared/participation.js';
import {
  DocumentReference,
  DocumentSnapshot,
  FieldValue,
  QueryDocumentSnapshot,
  Timestamp,
  Transaction,
  WriteBatch,
} from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminDb } from './config/firebaseAdmin.js';
import {
  assertCleaningManager,
  assertHospitalityEditor,
  assertHospitalityManager,
  getRequesterProfile,
} from './planning-schedules/permissions.js';
import {
  dayRange,
  formatDateKey,
  parseDateKey,
  resolveTimeZone,
  zonedDateKey,
  zonedDayRange,
} from './planning-schedules/date-utils.js';
import {
  buildPlanningMeetingSkeleton,
  existingMeetingDateKey,
  planningMeetingDocId,
  type HospitalityMeetingType,
} from './planning-schedules/generation.js';
import {
  addDaysToDateKey,
  buildPlanningMeetingCandidates,
  DEFAULT_PLANNING_TIME_ZONE,
  planningWeekStart,
  reconcilePlanningMeetingCandidates,
} from './shared/planning-meetings.js';
import { isElderOrServant } from './shared/privileges.js';
import { buildProgramSections } from './shared/meeting-program-templates.js';
import { assertAdministrativeBillingAccess, assertCongregationAccess } from './users/authorization.js';

export type { RequesterProfile } from './planning-schedules/permissions.js';
export { assertHospitalityEditor, assertHospitalityManager } from './planning-schedules/permissions.js';

type PublishSchedulePayload = {
  congregationId?: unknown;
  scheduleId?: unknown;
  syncMeetings?: unknown;
};

type EnsurePlanningMeetingsPayload = {
  congregationId?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  midweekDay?: unknown;
  weekendDay?: unknown;
  timeZone?: unknown;
};

type SubstituteHospitalityAssignmentPayload = {
  congregationId?: unknown;
  scheduleId?: unknown;
  itemId?: unknown;
  newUserId?: unknown;
};

type AssignHospitalityAssignmentPayload = SubstituteHospitalityAssignmentPayload & {
  meetingId?: unknown;
  meetingDate?: unknown;
  meetingType?: unknown;
  roleKey?: unknown;
};

type EnsurePlanningMeetingsResult = {
  ok: true;
  createdMidweek: number;
  createdWeekend: number;
  existing: number;
};

type HospitalityRoleKey =
  | 'chairman'
  | 'microphoneOne'
  | 'microphoneTwo'
  | 'microphoneThree'
  | 'attendantDoor'
  | 'attendantAuditorium'
  | 'attendantExtra'
  | 'watchtowerReader'
  | 'midweekBibleStudyReader'
  | 'audioVideo';

type HospitalityScheduleItem = {
  meetingId?: string;
  meetingDate: string;
  meetingType: HospitalityMeetingType;
  roleKey: HospitalityRoleKey;
  roleLabel: string;
  userId: string;
  userNameSnapshot: string;
};

type FirestoreRecord = Record<string, unknown>;

const HOSPITALITY_SECTION_KEY = 'hospitalityMicrophones';

const HOSPITALITY_ROLE_LABELS: Record<HospitalityRoleKey, string> = {
  chairman: 'Presidente',
  microphoneOne: 'Microfono 1',
  microphoneTwo: 'Microfono 2',
  microphoneThree: 'Microfono 3',
  attendantDoor: 'Acomodador de puerta',
  attendantAuditorium: 'Acomodador de auditorio',
  attendantExtra: 'Acomodador extra',
  watchtowerReader: 'Lector del Estudio de la Atalaya',
  midweekBibleStudyReader: 'Lector del Estudio Biblico',
  audioVideo: 'Audio y video',
};

// Orden de aparicion en la seccion de la reunion: el presidente siempre va primero.
const HOSPITALITY_ROLE_ORDER: Record<HospitalityRoleKey, number> = {
  chairman: 0,
  microphoneOne: 1,
  microphoneTwo: 2,
  microphoneThree: 3,
  attendantDoor: 4,
  attendantAuditorium: 5,
  attendantExtra: 6,
  audioVideo: 7,
  watchtowerReader: 8,
  midweekBibleStudyReader: 8,
};

export { buildPlanningMeetingSkeleton, planningMeetingDocId } from './planning-schedules/generation.js';
export { PLANNING_MEETING_TITLES } from './planning-schedules/generation.js';

const normalizeText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const normalizeComparableText = (value: unknown): string =>
  (normalizeText(value) ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' ? value as Record<string, unknown> : null;

const resolveIsActive = (data: Record<string, unknown>): boolean => {
  if (typeof data.isActive === 'boolean') return data.isActive;
  return data.status === 'active';
};

const parsePayload = (raw: unknown): { congregationId: string; scheduleId: string; syncMeetings: boolean } => {
  const data = raw as PublishSchedulePayload;
  const congregationId = normalizeText(data?.congregationId);
  const scheduleId = normalizeText(data?.scheduleId);

  if (!congregationId || !scheduleId) {
    throw new HttpsError('invalid-argument', 'congregationId y scheduleId son obligatorios.');
  }

  return {
    congregationId,
    scheduleId,
    syncMeetings: data.syncMeetings === true,
  };
};

const parseSubstitutePayload = (
  raw: unknown
): { congregationId: string; scheduleId: string; itemId: string; newUserId: string } => {
  const data = raw as SubstituteHospitalityAssignmentPayload;
  const congregationId = normalizeText(data?.congregationId);
  const scheduleId = normalizeText(data?.scheduleId);
  const itemId = normalizeText(data?.itemId);
  const newUserId = normalizeText(data?.newUserId);

  if (!congregationId || !scheduleId || !itemId || !newUserId) {
    throw new HttpsError(
      'invalid-argument',
      'congregationId, scheduleId, itemId y newUserId son obligatorios.'
    );
  }

  return { congregationId, scheduleId, itemId, newUserId };
};

const parseAssignPayload = (raw: unknown): {
  congregationId: string; scheduleId: string; meetingId: string; meetingDate: string;
  meetingType: HospitalityMeetingType; roleKey: HospitalityRoleKey; newUserId: string;
} => {
  const data = raw as AssignHospitalityAssignmentPayload;
  const congregationId = normalizeText(data?.congregationId);
  const scheduleId = normalizeText(data?.scheduleId);
  const meetingId = normalizeText(data?.meetingId);
  const meetingDate = normalizeText(data?.meetingDate);
  const newUserId = normalizeText(data?.newUserId);
  const meetingType = data?.meetingType === 'midweek' || data?.meetingType === 'weekend' ? data.meetingType : undefined;
  const roleKey = normalizeText(data?.roleKey) as HospitalityRoleKey | undefined;
  if (!congregationId || !scheduleId || !meetingId || !meetingDate || !parseDateKey(meetingDate) || !newUserId || !meetingType || !roleKey || !(roleKey in HOSPITALITY_ROLE_LABELS)) {
    throw new HttpsError('invalid-argument', 'Los datos de la nueva asignacion no son validos.');
  }
  return { congregationId, scheduleId, meetingId, meetingDate, meetingType, roleKey, newUserId };
};

const MAX_PLANNING_DAYS = 62;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const parsePlanningDay = (value: unknown, fieldName: string): number => {
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 6) {
    throw new HttpsError('invalid-argument', `${fieldName} debe ser un entero entre 0 y 6.`);
  }
  return value as number;
};

// Espejo backend de validatePlanningWindow/buildPlanningWindow en
// src/services/planning/operational-planning-service.ts (maximo 62 dias, maximo
// dos meses calendario). Si el criterio cambia alla, cambiar aqui tambien.
// Compartido por parseEnsurePlanningMeetingsPayload y
// saveHospitalityScheduleDraftByManager para no validar la ventana dos veces
// con criterios que puedan divergir.
export const parsePlanningWindow = (
  startDateKey: string,
  endDateKey: string,
  todayKey = formatDateKey(new Date())
): { startDate: Date; endDate: Date; monthIds: string[] } => {
  const startDate = parseDateKey(startDateKey);
  const endDate = parseDateKey(endDateKey);
  if (!startDate || !endDate || startDate > endDate) {
    throw new HttpsError('invalid-argument', 'El rango de fechas no es valido.');
  }

  if (formatDateKey(endDate) < todayKey) {
    throw new HttpsError('invalid-argument', 'La lista no puede cubrir un rango completamente anterior a hoy.');
  }

  const totalDays = Math.floor((endDate.getTime() - startDate.getTime()) / MS_PER_DAY) + 1;
  if (totalDays > MAX_PLANNING_DAYS) {
    throw new HttpsError(
      'invalid-argument',
      `La lista no puede cubrir mas de ${MAX_PLANNING_DAYS} dias.`
    );
  }

  const monthIds = new Set<string>();
  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    monthIds.add(formatDateKey(cursor).slice(0, 7));
    cursor.setDate(cursor.getDate() + 1);
  }
  if (monthIds.size > 2) {
    throw new HttpsError(
      'invalid-argument',
      'La lista no puede cubrir mas de dos meses calendario.'
    );
  }

  return { startDate, endDate, monthIds: Array.from(monthIds) };
};

const parseEnsurePlanningMeetingsPayload = (
  raw: unknown
): {
  congregationId: string;
  startDate: string;
  endDate: string;
  midweekDay: number;
  weekendDay: number;
  timeZone: string;
  today: string;
} => {
  const data = raw as EnsurePlanningMeetingsPayload;
  const congregationId = normalizeText(data?.congregationId);
  const startDateKey = normalizeText(data?.startDate);
  const endDateKey = normalizeText(data?.endDate);

  if (!congregationId || !startDateKey || !endDateKey) {
    throw new HttpsError(
      'invalid-argument',
      'congregationId, startDate y endDate son obligatorios.'
    );
  }

  const timeZone = resolveTimeZone(data.timeZone, DEFAULT_PLANNING_TIME_ZONE);
  const today = zonedDateKey(new Date(), timeZone);
  parsePlanningWindow(startDateKey, endDateKey, today);

  return {
    congregationId,
    startDate: startDateKey,
    endDate: endDateKey,
    timeZone,
    today,
    midweekDay: parsePlanningDay(data.midweekDay, 'midweekDay'),
    weekendDay: parsePlanningDay(data.weekendDay, 'weekendDay'),
  };
};

const rangesOverlap = (
  leftStart: string,
  leftEnd: string,
  rightStart: string,
  rightEnd: string
): boolean => leftStart <= rightEnd && rightStart <= leftEnd;

type ScheduleCollectionName = 'cleaningSchedules' | 'hospitalitySchedules';
type OverlapParams = {
  congregationId: string;
  collectionName: ScheduleCollectionName;
  scheduleId: string;
  startDate: string;
  endDate: string;
};

// Solo listas publicadas que terminan en o despues del inicio del rango: las pasadas no pueden
// traslapar. Acota lecturas (y el rango bloqueado en la transaccion) en lugar de leer todo el
// historial publicado. Indice: (congregationId, status, endDate) en firestore.indexes.json.
const publishedSchedulesQuery = (congregationId: string, collectionName: ScheduleCollectionName, startDate: string) =>
  adminDb.collection('congregations').doc(congregationId).collection(collectionName)
    .where('congregationId', '==', congregationId)
    .where('status', '==', 'published')
    .where('endDate', '>=', startDate);

const throwOnPublishedOverlap = (docs: QueryDocumentSnapshot[], params: OverlapParams): void => {
  const conflict = docs.find((doc) => {
    if (doc.id === params.scheduleId) return false;
    const data = doc.data() as Record<string, unknown>;
    const startDate = normalizeText(data.startDate);
    const endDate = normalizeText(data.endDate);
    return Boolean(startDate && endDate && rangesOverlap(params.startDate, params.endDate, startDate, endDate));
  });

  if (conflict) {
    throw new HttpsError('already-exists', 'Ya existe una lista publicada que se traslapa con ese rango.');
  }
};

// Validacion temprana fuera de transaccion: solo para fallar rapido.
const assertNoPublishedOverlap = async (params: OverlapParams): Promise<void> => {
  const snap = await publishedSchedulesQuery(params.congregationId, params.collectionName, params.startDate).get();
  throwOnPublishedOverlap(snap.docs, params);
};

// Validacion autoritativa: la consulta forma parte del read-set de la transaccion, de modo
// que dos publicaciones simultaneas con rangos traslapados no pueden confirmarse ambas.
const assertNoPublishedOverlapInTransaction = async (transaction: Transaction, params: OverlapParams): Promise<void> => {
  const snap = await transaction.get(publishedSchedulesQuery(params.congregationId, params.collectionName, params.startDate));
  throwOnPublishedOverlap(snap.docs, params);
};

const readPublishRange = (data: Record<string, unknown>, congregationId: string): { startDate: string; endDate: string } => {
  if (normalizeText(data.congregationId) !== congregationId) {
    throw new HttpsError('permission-denied', 'La lista no pertenece a esta congregacion.');
  }
  const startDate = normalizeText(data.startDate);
  const endDate = normalizeText(data.endDate);
  if (!startDate || !endDate) {
    throw new HttpsError('failed-precondition', 'La lista no tiene rango valido.');
  }
  return { startDate, endDate };
};

const getScheduleForPublish = async (params: {
  congregationId: string;
  collectionName: 'cleaningSchedules' | 'hospitalitySchedules';
  scheduleId: string;
}): Promise<Record<string, unknown>> => {
  const ref = adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection(params.collectionName)
    .doc(params.scheduleId);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new HttpsError('not-found', 'Lista no encontrada.');
  }

  const data = snap.data() as Record<string, unknown>;
  await assertNoPublishedOverlap({ ...params, ...readPublishRange(data, params.congregationId) });

  return data;
};

// Publicacion idempotente: un reintento sobre una lista ya publicada no reescribe publishedAt.
const publishCleaningSchedule = async (params: {
  congregationId: string;
  scheduleId: string;
  requesterUid: string;
}): Promise<void> => {
  const collectionName = 'cleaningSchedules';
  await getScheduleForPublish({ ...params, collectionName });
  const ref = adminDb.collection('congregations').doc(params.congregationId)
    .collection(collectionName).doc(params.scheduleId);
  await adminDb.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Lista no encontrada.');
    const data = snap.data() as Record<string, unknown>;
    const range = readPublishRange(data, params.congregationId);
    await assertNoPublishedOverlapInTransaction(transaction, { ...params, collectionName, ...range });
    if (data.status === 'published') return;
    transaction.update(ref, {
      status: 'published',
      updatedBy: params.requesterUid,
      updatedAt: FieldValue.serverTimestamp(),
      publishedAt: FieldValue.serverTimestamp(),
    });
  });
};

const toMeetingKind = (value: unknown): 'midweek' | 'weekend' =>
  value === 'midweek' ? 'midweek' : 'weekend';

const syncCleaningScheduleToMeetings = async (params: {
  congregationId: string;
  scheduleId: string;
  requesterUid: string;
  requesterName: string;
}): Promise<{ syncedMeetings: number; missingMeetings: number }> => {
  const itemsSnap = await adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection('cleaningSchedules')
    .doc(params.scheduleId)
    .collection('items')
    .where('status', '==', 'scheduled')
    .get();

  let syncedMeetings = 0;
  let missingMeetings = 0;

  for (const itemDoc of itemsSnap.docs) {
    const item = itemDoc.data() as Record<string, unknown>;
    const meetingDate = normalizeText(item.meetingDate);
    const cleaningGroupId = normalizeText(item.cleaningGroupId);
    const cleaningGroupName = normalizeText(item.cleaningGroupName);

    if (!meetingDate || !cleaningGroupId || !cleaningGroupName) {
      continue;
    }

    const range = dayRange(meetingDate);
    const meetingType = toMeetingKind(item.meetingType);
    const meetingsSnap = await adminDb
      .collection('congregations')
      .doc(params.congregationId)
      .collection('meetings')
      .where('meetingDate', '>=', range.start)
      .where('meetingDate', '<=', range.end)
      .limit(10)
      .get();
    const meetingDoc = meetingsSnap.docs.find(
      (doc) => classifyMeetingKind(doc.data() as FirestoreRecord) === meetingType
    );

    if (!meetingDoc) {
      missingMeetings += 1;
      continue;
    }

    const meetingRef = meetingDoc.ref;
    const meetingData = meetingDoc.data() as Record<string, unknown>;
    const meetingTitle = normalizeText(meetingData.title) ?? 'Reunion';
    const assignmentsRef = meetingRef.collection('assignments');
    const assignmentId = `cleaning-${cleaningGroupId}`;
    const batch = adminDb.batch();

    batch.set(
      assignmentsRef.doc(assignmentId),
      {
        congregationId: params.congregationId,
        meetingId: meetingDoc.id,
        source: 'meeting-cleaning',
        category: 'cleaning',
        type: 'cleaning',
        title: `Limpieza - ${cleaningGroupName}`,
        description: meetingTitle,
        notes: meetingTitle,
        priority: 'medium',
        cleaningGroupId,
        cleaningGroupName,
        assignedToGroupId: cleaningGroupId,
        assignedToName: cleaningGroupName,
        assignedByUid: params.requesterUid,
        assignedByName: params.requesterName,
        createdBy: params.requesterUid,
        updatedBy: params.requesterUid,
        dueDate: range.start,
        date: range.start,
        status: 'pending',
        assignedUsers: [],
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    batch.update(meetingRef, {
      cleaningAssignmentMode: 'selected',
      cleaningGroupIds: [cleaningGroupId],
      cleaningGroupNames: [cleaningGroupName],
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: params.requesterUid,
    });

    await batch.commit();
    syncedMeetings += 1;
  }

  return { syncedMeetings, missingMeetings };
};

const isHospitalityRoleKey = (value: unknown): value is HospitalityRoleKey =>
  value === 'chairman' ||
  value === 'microphoneOne' ||
  value === 'microphoneTwo' ||
  value === 'microphoneThree' ||
  value === 'attendantDoor' ||
  value === 'attendantAuditorium' ||
  value === 'attendantExtra' ||
  value === 'watchtowerReader' ||
  value === 'midweekBibleStudyReader' ||
  value === 'audioVideo';

const normalizeHospitalityItem = (value: FirestoreRecord): HospitalityScheduleItem | null => {
  const meetingDate = normalizeText(value.meetingDate);
  const meetingType = value.meetingType === 'midweek' ? 'midweek' : value.meetingType === 'weekend' ? 'weekend' : undefined;
  const roleKey = isHospitalityRoleKey(value.roleKey) ? value.roleKey : undefined;
  const userId = normalizeText(value.userId);
  const userNameSnapshot = normalizeText(value.userNameSnapshot);

  if (!meetingDate || !meetingType || !roleKey || !userId || !userNameSnapshot) {
    return null;
  }

  return {
    meetingId: normalizeText(value.meetingId),
    meetingDate,
    meetingType,
    roleKey,
    roleLabel: normalizeText(value.roleLabel) ?? HOSPITALITY_ROLE_LABELS[roleKey],
    userId,
    userNameSnapshot,
  };
};

const getWeekStartDateKey = (dateKey: string): string => {
  const date = parseDateKey(dateKey);
  if (!date) throw new HttpsError('failed-precondition', 'La fecha de reunion no es valida.');
  const shift = date.getDay() === 0 ? -6 : 1 - date.getDay();
  date.setDate(date.getDate() + shift);
  return formatDateKey(date);
};

const getWeekEndDateKey = (weekStartDate: string): string => {
  const date = parseDateKey(weekStartDate);
  if (!date) throw new HttpsError('failed-precondition', 'La semana de salida no es valida.');
  date.setDate(date.getDate() + 6);
  return formatDateKey(date);
};

const assertNoHospitalityOutgoingTalkConflicts = async (params: {
  congregationId: string;
  scheduleId: string;
  scheduleData: Record<string, unknown>;
}): Promise<void> => {
  const startDate = normalizeText(params.scheduleData.startDate);
  const endDate = normalizeText(params.scheduleData.endDate);
  if (!startDate || !endDate) {
    throw new HttpsError('failed-precondition', 'La lista no tiene rango valido.');
  }

  const startWeek = getWeekStartDateKey(startDate);
  const endWeek = getWeekStartDateKey(endDate);
  const [itemsSnap, outgoingSnap] = await Promise.all([
    adminDb
      .collection('congregations')
      .doc(params.congregationId)
      .collection('hospitalitySchedules')
      .doc(params.scheduleId)
      .collection('items')
      .where('status', '==', 'scheduled')
      .get(),
    adminDb
      .collection('congregations')
      .doc(params.congregationId)
      .collection('outgoingTalks')
      .where('status', '==', 'scheduled')
      .where('weekStartDate', '>=', startWeek)
      .where('weekStartDate', '<=', endWeek)
      .get(),
  ]);

  const outgoingTalks = outgoingSnap.docs.map((docSnap) => docSnap.data() as FirestoreRecord);
  for (const itemDoc of itemsSnap.docs) {
    const item = normalizeHospitalityItem(itemDoc.data() as FirestoreRecord);
    if (!item || item.meetingType !== 'weekend') continue;

    const conflict = outgoingTalks.find((talk) => {
      const weekStartDate = normalizeText(talk.weekStartDate);
      return normalizeText(talk.speakerUserId) === item.userId &&
        Boolean(
          weekStartDate &&
          item.meetingDate >= weekStartDate &&
          item.meetingDate <= getWeekEndDateKey(weekStartDate)
        );
    });
    if (!conflict) continue;

    const name = normalizeText(conflict.speakerName) ?? item.userNameSnapshot;
    const date = normalizeText(conflict.talkDate) ?? item.meetingDate;
    throw new HttpsError(
      'failed-precondition',
      `${name} no puede tener asignaciones el fin de semana: sale a discursar esa semana (${date}).`
    );
  }
};

// Version acotada a un solo usuario/fecha de assertNoHospitalityOutgoingTalkConflicts,
// usada por la sustitucion puntual (AM-4) en vez de recorrer todo el rango de la lista.
// Reutiliza la misma forma de query (status + rango de weekStartDate) para no requerir
// un indice compuesto nuevo.
const assertNoSingleHospitalitySubstitutionConflict = async (params: {
  congregationId: string;
  meetingDate: string;
  newUserId: string;
  newUserName: string;
}): Promise<void> => {
  const weekStart = getWeekStartDateKey(params.meetingDate);
  const outgoingSnap = await adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection('outgoingTalks')
    .where('status', '==', 'scheduled')
    .where('weekStartDate', '>=', weekStart)
    .where('weekStartDate', '<=', weekStart)
    .get();

  const conflict = outgoingSnap.docs
    .map((docSnap) => docSnap.data() as FirestoreRecord)
    .find((talk) => normalizeText(talk.speakerUserId) === params.newUserId);

  if (!conflict) return;

  const date = normalizeText(conflict.talkDate) ?? params.meetingDate;
  throw new HttpsError(
    'failed-precondition',
    `${params.newUserName} no puede tener asignaciones el fin de semana: sale a discursar esa semana (${date}).`
  );
};

// Espejo del backend de isEligibleForHospitalityRole
// (src/modules/assignments/utils/hospitality-eligibility.ts). Todos los roles de
// hospitalidad exigen anciano o siervo ministerial; si eso cambia, actualizar ambos.
const isHospitalityEligible = (
  data: Record<string, unknown>, role: HospitalityRoleKey, meetingType: HospitalityMeetingType
): boolean => {
  const profile = readParticipation(data.participation);
  return isElderOrServant(data) && (!profile || participationAllows(profile, role, meetingType));
};

function assertProgramAvailability(meeting: FirestoreRecord | undefined, role: HospitalityRoleKey, uid: string) {
  if (!meeting || !Array.isArray(meeting.sections)) return;
  const start = meeting.startDate instanceof Timestamp ? meeting.startDate.toDate() : undefined;
  const reservations = programReservations(meeting.sections, meetingStartMinute(start));
  if ((role.startsWith('microphone') && reservations.readers.has(uid))
      || (role.startsWith('attendant') && reservations.opening.has(uid))) {
    throw new HttpsError('failed-precondition', 'La persona tiene una parte incompatible en esta reunión.');
  }
}

const publishEligibleHospitalitySchedule = async (params: {
  congregationId: string;
  scheduleId: string;
  requesterUid: string;
}): Promise<void> => {
  const ref = adminDb.collection('congregations').doc(params.congregationId)
    .collection('hospitalitySchedules').doc(params.scheduleId);
  await adminDb.runTransaction(async transaction => {
    const schedule = await transaction.get(ref);
    if (schedule.get('status') === 'published') return;
    if (schedule.get('status') !== 'draft') throw new HttpsError('failed-precondition', 'La lista no es un borrador.');
    await assertNoPublishedOverlapInTransaction(transaction, {
      congregationId: params.congregationId,
      collectionName: 'hospitalitySchedules',
      scheduleId: params.scheduleId,
      ...readPublishRange(schedule.data() as Record<string, unknown>, params.congregationId),
    });
    const itemsSnap = await transaction.get(ref.collection('items').where('status', '==', 'scheduled'));
    const items = itemsSnap.docs
      .map((itemDoc) => normalizeHospitalityItem(itemDoc.data() as FirestoreRecord))
      .filter((item): item is HospitalityScheduleItem => item !== null);

    const meetingIds = Array.from(new Set(items.map((item) => item.meetingId).filter((id): id is string => Boolean(id))));
    const meetingSnaps = await Promise.all(meetingIds.map((meetingId) => transaction.get(adminDb.collection('congregations')
      .doc(params.congregationId).collection('meetings').doc(meetingId))));
    const chairmanByMeetingId = new Map<string, { userId?: string; name?: string }>();
    meetingIds.forEach((meetingId, index) => chairmanByMeetingId.set(
      meetingId,
      meetingSnaps[index].exists
        ? {
            userId: normalizeText((meetingSnaps[index].data() as FirestoreRecord).chairmanUserId),
            name: normalizeText((meetingSnaps[index].data() as FirestoreRecord).chairman),
          }
        : {}
    ));
    assertNoDuplicateHospitalityAssignees(items, chairmanByMeetingId);

    const userIds = Array.from(new Set(items.map((item) => item.userId)));
    const userSnaps = await Promise.all(
      userIds.map((userId) => transaction.get(adminDb.collection('users').doc(userId)))
    );
    const usersById = new Map(
      userSnaps
        .filter((snap) => snap.exists)
        .map((snap) => [snap.id, snap.data() as FirestoreRecord])
    );

    const proposed = [];
    for (const item of items) {
      const meeting = meetingSnaps[meetingIds.indexOf(item.meetingId ?? '')]?.data();
      assertProgramAvailability(meeting, item.roleKey, item.userId);
      const profile = readParticipation(usersById.get(item.userId)?.participation);
      if (profile) proposed.push({ uid: item.userId, date: item.meetingDate, profile });
      const userData = usersById.get(item.userId);
      if (!userData || !resolveIsActive(userData) || userData.congregationId !== params.congregationId || !isHospitalityEligible(userData, item.roleKey, item.meetingType)) {
        throw new HttpsError(
          'failed-precondition',
          `${item.userNameSnapshot} no tiene autorización para ${item.roleLabel} (${item.meetingDate}).`
        );
      }
    }
    await assertAvailable(transaction, ref.parent.parent!,
      items.map(item => ({ uid: item.userId, date: item.meetingDate, name: item.userNameSnapshot })));
    await enforceParticipationLimits(transaction, ref.parent.parent!, proposed, { scheduleId: ref.id });
    transaction.update(ref, { status: 'published', updatedBy: params.requesterUid,
      updatedAt: FieldValue.serverTimestamp(), publishedAt: FieldValue.serverTimestamp() });
  });
};

export const isReaderRole = (roleKey: HospitalityRoleKey): boolean =>
  roleKey === 'watchtowerReader' || roleKey === 'midweekBibleStudyReader';

const createHospitalityAssignee = (item: HospitalityScheduleItem): FirestoreRecord => ({
  id: `${item.roleKey}-${item.userId}`,
  assigneeType: 'registeredUser',
  assigneeUserId: item.userId,
  assigneeNameSnapshot: item.userNameSnapshot,
});

const markHospitalityAssignment = (assignment: FirestoreRecord): FirestoreRecord => ({
  ...assignment,
  controlledBy: 'hospitalityMicrophones',
  lockedFromMeetingEditor: true,
  sourceModule: 'hospitalityMicrophones',
});

const createHospitalityAssignment = (item: HospitalityScheduleItem): FirestoreRecord =>
  markHospitalityAssignment({
    assignmentKey: `${HOSPITALITY_SECTION_KEY}-${item.roleKey}`,
    sectionKey: HOSPITALITY_SECTION_KEY,
    title: HOSPITALITY_ROLE_LABELS[item.roleKey] ?? item.roleLabel,
    roleLabel: item.roleLabel || HOSPITALITY_ROLE_LABELS[item.roleKey],
    assignmentScope: 'internal',
    assignees: [createHospitalityAssignee(item)],
  });

export const isControlledReaderAssignment = (sectionKey: string, assignment: FirestoreRecord): boolean => {
  const roleLabel = normalizeComparableText(assignment.roleLabel);
  // Las reuniones guardadas antes perdian roleLabel; el titulo basta para reconocer el puesto.
  const isReaderLabel = !roleLabel || roleLabel === 'lector';
  const title = normalizeComparableText(assignment.title);

  if (sectionKey === 'livingAsChristians') {
    return isReaderLabel && title === 'lector';
  }

  if (sectionKey.startsWith('weekendAssignments')) {
    return isReaderLabel && title.includes('lector del estudio');
  }

  return false;
};

const withSectionOrder = (sections: FirestoreRecord[]): FirestoreRecord[] =>
  sections.map((section, index) => ({ ...section, order: index }));

const getSectionAssignments = (section: FirestoreRecord): FirestoreRecord[] =>
  Array.isArray(section.assignments)
    ? section.assignments.filter((item): item is FirestoreRecord => item !== null && typeof item === 'object')
    : [];

export const applyReaderItemsToSections = (
  sections: FirestoreRecord[],
  items: HospitalityScheduleItem[],
  meetingType: HospitalityMeetingType
): { sections: FirestoreRecord[]; placed: boolean } => {
  const targetRole =
    meetingType === 'midweek' ? 'midweekBibleStudyReader' : 'watchtowerReader';
  const item = items.find((candidate) => candidate.roleKey === targetRole);
  if (!item) return { sections, placed: false };

  let placed = false;
  const nextSections = sections.map((section) => {
    const sectionKey = normalizeText(section.sectionKey) ?? '';
    return {
      ...section,
      assignments: getSectionAssignments(section).map((assignment) => {
        if (!isControlledReaderAssignment(sectionKey, assignment)) {
          return assignment;
        }

        placed = true;
        const existingAssignee = Array.isArray(assignment.assignees)
          ? assignment.assignees.find((assignee) => assignee && typeof assignee === 'object') as FirestoreRecord | undefined
          : undefined;

        return markHospitalityAssignment({
          ...assignment,
          assignees: [
            {
              ...createHospitalityAssignee(item),
              publishNotificationSentAt: existingAssignee?.publishNotificationSentAt,
              reminderSentAt: existingAssignee?.reminderSentAt,
            },
          ],
        });
      }),
    };
  });

  return { sections: nextSections, placed };
};

export const upsertHospitalitySection = (
  sections: FirestoreRecord[],
  items: HospitalityScheduleItem[],
  includeReaders: boolean
): FirestoreRecord[] => {
  const sectionItems = includeReaders ? items : items.filter((item) => !isReaderRole(item.roleKey));
  const existingIndex = sections.findIndex((section) => section.sectionKey === HOSPITALITY_SECTION_KEY);
  if (sectionItems.length === 0 && existingIndex < 0) return sections;

  const existingSection = existingIndex >= 0 ? sections[existingIndex] : undefined;
  // Incluye al lector ya colocado en su parte, para no dejarlo repetido aqui.
  const controlledKeys = new Set(
    items.map((item) => `${HOSPITALITY_SECTION_KEY}-${item.roleKey}`)
  );
  const existingAssignments = existingSection
    ? getSectionAssignments(existingSection).filter(
        (assignment) => !controlledKeys.has(normalizeText(assignment.assignmentKey) ?? '')
      )
    : [];
  const orderedSectionItems = [...sectionItems].sort(
    (left, right) => HOSPITALITY_ROLE_ORDER[left.roleKey] - HOSPITALITY_ROLE_ORDER[right.roleKey]
  );
  const controlledAssignments = orderedSectionItems.map((item) => createHospitalityAssignment(item));
  const nextSection: FirestoreRecord = {
    ...(existingSection ?? {}),
    sectionKey: HOSPITALITY_SECTION_KEY,
    title: 'Micrófonos, Acomodadores y Lectores',
    order:
      typeof existingSection?.order === 'number' && Number.isFinite(existingSection.order)
        ? existingSection.order
        : sections.length,
    sectionType: 'dynamic',
    isRequired: false,
    isEnabled: true,
    colorToken: 'teal',
    assignments: [...existingAssignments, ...controlledAssignments],
  };

  if (existingIndex < 0) {
    return withSectionOrder([...sections, nextSection]);
  }

  return withSectionOrder(
    sections.map((section, index) => (index === existingIndex ? nextSection : section))
  );
};

export const collectAssignedUserIdsFromSections = (sections: FirestoreRecord[]): string[] => {
  const ids = new Set<string>();

  sections.forEach((section) => {
    if (section.isEnabled === false) return;

    getSectionAssignments(section).forEach((assignment) => {
      if (assignment.assignmentScope !== 'internal') return;

      const assignees = Array.isArray(assignment.assignees) ? assignment.assignees : [];
      assignees.forEach((rawAssignee) => {
        if (!rawAssignee || typeof rawAssignee !== 'object') return;
        const assignee = rawAssignee as FirestoreRecord;
        if (assignee.assigneeType !== 'registeredUser') return;
        const userId = normalizeText(assignee.assigneeUserId);
        if (userId) ids.add(userId);
      });
    });
  });

  return Array.from(ids);
};

const getMeetingSections = (meetingData: FirestoreRecord): FirestoreRecord[] => {
  const rawSections = Array.isArray(meetingData.sections)
    ? meetingData.sections
    : Array.isArray(meetingData.midweekSections)
      ? meetingData.midweekSections
      : [];

  return rawSections
    .filter((section): section is FirestoreRecord => section !== null && typeof section === 'object')
    .sort((left, right) => {
      const leftOrder = typeof left.order === 'number' && Number.isFinite(left.order) ? left.order : 0;
      const rightOrder = typeof right.order === 'number' && Number.isFinite(right.order) ? right.order : 0;
      return leftOrder - rightOrder;
    })
    .map((section, index) => ({ ...section, order: index }));
};

/** El planificador creaba las reuniones sin programa: aqui recuperan las secciones que les faltan. */
const withProgramSections = (meetingData: FirestoreRecord, meetingType: HospitalityMeetingType): FirestoreRecord[] => {
  const sections = getMeetingSections(meetingData);
  if (!Array.isArray(meetingData.sections) && sections.length > 0) return sections;

  const program = buildProgramSections(meetingType);
  const existing = new Set(sections.map((section) => section.sectionKey));
  const missing = program.filter((section) => !existing.has(section.sectionKey));
  return withSectionOrder(missing.length === program.length ? [...missing, ...sections] : [...sections, ...missing]);
};

export const applyHospitalityItemsToMeetingSections = (
  meetingData: FirestoreRecord,
  items: HospitalityScheduleItem[],
  meetingType: HospitalityMeetingType
): FirestoreRecord[] => {
  let sections = withProgramSections(meetingData, meetingType);
  const reader = applyReaderItemsToSections(sections, items, meetingType);
  sections = reader.sections;
  sections = upsertHospitalitySection(sections, items, !reader.placed);
  return sections;
};

const groupHospitalityItemsByMeeting = (
  items: HospitalityScheduleItem[]
): Map<string, HospitalityScheduleItem[]> => {
  const grouped = new Map<string, HospitalityScheduleItem[]>();

  items.forEach((item) => {
    const key = `${item.meetingDate}::${item.meetingType}`;
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  });

  return grouped;
};

// Clasifica una reunion como 'midweek' o 'weekend' a partir de meetingCategory/type.
// Devuelve null para cualquier otra cosa (reuniones especiales: asamblea, visita
// del superintendente, etc.) en vez de adivinar -- antes, cualquier reunion no
// clasificada como entre semana se contaba como fin de semana, lo que podia
// sincronizar asignaciones de hospitalidad en una reunion especial en vez de la
// reunion de fin de semana real. Compartida por findMeetingForDateAndType (sync
// puntual) y ensurePlanningMeetingsByManager (deteccion masiva de reuniones
// existentes) para que ambas usen el mismo criterio.
export const classifyMeetingKind = (
  data: FirestoreRecord
): HospitalityMeetingType | null => {
  const category = normalizeText(data.meetingCategory);
  const type = normalizeText(data.type);
  if (category === 'midweek' || type === 'midweek') return 'midweek';
  if (category === 'weekend' || type === 'weekend') return 'weekend';
  return null;
};

const MEETING_MATCH_QUERY_LIMIT = 25;

// Valida si el meetingId persistido en un item (params.data, con su
// meetingDate/meetingCategory/type) sigue siendo el candidato correcto para la
// fecha y tipo solicitados. Extraida como funcion pura -- separada de la lectura
// a Firestore -- para poder probar la decision sin mockear el Admin SDK.
export const isPreferredMeetingMatch = (params: {
  data: FirestoreRecord;
  requestedDateRange: { start: Timestamp; end: Timestamp };
  meetingType: HospitalityMeetingType;
}): boolean => {
  const meetingDateValue = params.data.meetingDate;
  const fallsOnRequestedDay =
    meetingDateValue instanceof Timestamp &&
    meetingDateValue.toMillis() >= params.requestedDateRange.start.toMillis() &&
    meetingDateValue.toMillis() <= params.requestedDateRange.end.toMillis();

  return fallsOnRequestedDay && classifyMeetingKind(params.data) === params.meetingType;
};

const findMeetingForDateAndType = async (params: {
  congregationId: string;
  meetingDate: string;
  meetingType: HospitalityMeetingType;
  preferredMeetingId?: string;
}): Promise<DocumentSnapshot | undefined> => {
  if (params.preferredMeetingId) {
    const preferredRef = adminDb
      .collection('congregations')
      .doc(params.congregationId)
      .collection('meetings')
      .doc(params.preferredMeetingId);
    const preferredSnap = await preferredRef.get();

    if (
      preferredSnap.exists &&
      isPreferredMeetingMatch({
        data: preferredSnap.data() as FirestoreRecord,
        requestedDateRange: dayRange(params.meetingDate),
        meetingType: params.meetingType,
      })
    ) {
      return preferredSnap;
    }
    // meetingId persistido pero invalido (fecha/tipo ya no coincide, o borrado):
    // no confiar en el, seguir con la busqueda por rango de abajo.
  }

  const range = dayRange(params.meetingDate);
  const meetingsSnap = await adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection('meetings')
    .where('meetingDate', '>=', range.start)
    .where('meetingDate', '<=', range.end)
    .orderBy('meetingDate', 'asc')
    .limit(MEETING_MATCH_QUERY_LIMIT)
    .get();

  const candidates = meetingsSnap.docs.filter(
    (doc) => classifyMeetingKind(doc.data() as FirestoreRecord) === params.meetingType
  );

  if (candidates.length > 1) {
    logger.warn('[hospitalityPlanning] Multiples reuniones candidatas para sincronizar', {
      congregationId: params.congregationId,
      meetingDate: params.meetingDate,
      meetingType: params.meetingType,
      candidateIds: candidates.map((doc) => doc.id),
    });
    return undefined;
  }

  return candidates[0];
};

// Sincroniza una unica reunion a partir de los items de hospitalidad ya resueltos
// para esa fecha/tipo. Compartido entre la sincronizacion masiva al publicar y la
// sustitucion puntual de una asignacion (AM-4), para no duplicar la logica de merge
// de secciones. Si se pasa `batch`, la escritura se agrega al batch en vez de aplicarse
// de inmediato, permitiendo agruparla atomicamente con otras escrituras del llamador.
const syncSingleMeetingFromItems = async (params: {
  congregationId: string;
  meetingDate: string;
  meetingType: HospitalityMeetingType;
  items: HospitalityScheduleItem[];
  requesterUid: string;
  batch?: WriteBatch;
}): Promise<{ synced: boolean }> => {
  const meetingDoc = await findMeetingForDateAndType({
    congregationId: params.congregationId,
    meetingDate: params.meetingDate,
    meetingType: params.meetingType,
    preferredMeetingId: params.items[0]?.meetingId,
  });

  if (!meetingDoc) {
    return { synced: false };
  }

  const meetingData = meetingDoc.data() as FirestoreRecord;
  const sections = applyHospitalityItemsToMeetingSections(
    meetingData,
    params.items,
    params.meetingType
  );

  // Compatibilidad con esqueletos creados por versiones anteriores. El planificador
  // ya no publica reuniones: solo actualiza sus asignaciones y las devuelve a revision.
  const isPlanningSkeleton =
    normalizeText(meetingData.origin) === 'hospitalityPlanning' ||
    meetingDoc.id.startsWith('planning-');

  const updatePayload: FirestoreRecord = {
    sections,
    assignedUserIds: collectAssignedUserIdsFromSections(sections),
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: params.requesterUid,
  };

  if (isPlanningSkeleton) {
    updatePayload.publicationStatus = 'awaiting_assignments';
  }

  if (params.batch) {
    params.batch.update(meetingDoc.ref, updatePayload);
  } else {
    await meetingDoc.ref.update(updatePayload);
  }

  return { synced: true };
};

const syncHospitalityScheduleToMeetings = async (params: {
  congregationId: string;
  scheduleId: string;
  requesterUid: string;
}): Promise<{ syncedMeetings: number; missingMeetings: number }> => {
  const itemsSnap = await adminDb
    .collection('congregations')
    .doc(params.congregationId)
    .collection('hospitalitySchedules')
    .doc(params.scheduleId)
    .collection('items')
    .where('status', '==', 'scheduled')
    .get();

  const items = itemsSnap.docs
    .map((itemDoc) => normalizeHospitalityItem(itemDoc.data() as FirestoreRecord))
    .filter((item): item is HospitalityScheduleItem => item !== null);
  const grouped = groupHospitalityItemsByMeeting(items);
  let syncedMeetings = 0;
  let missingMeetings = 0;

  for (const groupedItems of grouped.values()) {
    const firstItem = groupedItems[0];
    const result = await syncSingleMeetingFromItems({
      congregationId: params.congregationId,
      meetingDate: firstItem.meetingDate,
      meetingType: firstItem.meetingType,
      items: groupedItems,
      requesterUid: params.requesterUid,
    });

    if (result.synced) syncedMeetings += 1;
    else missingMeetings += 1;
  }

  return { syncedMeetings, missingMeetings };
};

// Esqueleto de reunion creado por ensurePlanningMeetingsByManager cuando no
// existe una reunion para la fecha/tipo. Debe satisfacer validMeetingData() de
// rules_src/11-meetings-validation.rules aunque el Admin SDK bypassee las rules
// al escribir: si no lo cumple, la reunion se crea igual pero el cliente no
// podra editarla despues (ver hasOnlyKeys/hasAllKeys de esa funcion). Por eso
// NO incluye un campo `origin`: no esta en allowedMeetingKeys(). La deteccion de
// "esqueleto del planificador" en syncSingleMeetingFromItems usa el prefijo del
// docId ('planning-...') en su lugar.
export const ensurePlanningMeetingsByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<EnsurePlanningMeetingsResult> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const rawData = request.data as EnsurePlanningMeetingsPayload;
    const congregationId = normalizeText(rawData?.congregationId);
    if (!congregationId) {
      throw new HttpsError('invalid-argument', 'congregationId es obligatorio.');
    }

    const requester = await getRequesterProfile(request.auth.uid);
    assertHospitalityManager(requester, congregationId);
    await assertAdministrativeBillingAccess(congregationId);
    const payload = parseEnsurePlanningMeetingsPayload(request.data);
    const candidates = buildPlanningMeetingCandidates(payload);

    // Una unica query de rango para todo el intervalo en vez de una consulta por
    // candidato (hasta ~18 round-trips en serie para una lista tipica), con el
    // mismo clasificador que findMeetingForDateAndType. Abarca semanas completas:
    // si la semana ya tiene su reunion otro dia, no se crea una segunda.
    const { timeZone } = payload;
    const firstMonday = planningWeekStart(payload.startDate);
    // Incluye los lunes guardados a medianoche UTC por versiones anteriores.
    const rangeStart = Timestamp.fromMillis(Math.min(
      zonedDayRange(firstMonday, timeZone).start.toMillis(),
      zonedDayRange(firstMonday, 'UTC').start.toMillis()
    ));
    const rangeEnd = zonedDayRange(addDaysToDateKey(planningWeekStart(payload.endDate), 6), timeZone).end;
    const meetings = adminDb.collection('congregations')
      .doc(payload.congregationId)
      .collection('meetings');
    const meetingsInRange = meetings
      .where('meetingDate', '>=', rangeStart)
      .where('meetingDate', '<=', rangeEnd);
    const requesterUid = request.auth.uid;

    return adminDb.runTransaction(async (transaction) => {
      const existingMeetingsSnap = await transaction.get(meetingsInRange);
      const existingMeetings = existingMeetingsSnap.docs.flatMap((doc) => {
        const data = doc.data() as FirestoreRecord;
        const meetingType = classifyMeetingKind(data);
        return meetingType && data.meetingDate instanceof Timestamp
          ? [{ dateKey: existingMeetingDateKey(doc.id, data.meetingDate.toDate(), timeZone), meetingType }]
          : [];
      });

      const { toCreate, createdMidweek, createdWeekend, existing } =
        reconcilePlanningMeetingCandidates(candidates, existingMeetings);

      for (const candidate of toCreate) {
        transaction.create(
          meetings.doc(planningMeetingDocId(candidate.dateKey, candidate.meetingType)),
          buildPlanningMeetingSkeleton({ ...candidate, requesterUid, timeZone })
        );
      }

      return { ok: true, createdMidweek, createdWeekend, existing };
    });
  }
);

export const publishCleaningScheduleByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true; syncedMeetings: number; missingMeetings: number }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = parsePayload(request.data);
    const requester = await getRequesterProfile(request.auth.uid);
    assertCleaningManager(requester, payload.congregationId);
    await assertAdministrativeBillingAccess(payload.congregationId);

    await publishCleaningSchedule({
      congregationId: payload.congregationId,
      scheduleId: payload.scheduleId,
      requesterUid: request.auth.uid,
    });

    const syncResult = payload.syncMeetings
      ? await syncCleaningScheduleToMeetings({
          congregationId: payload.congregationId,
          scheduleId: payload.scheduleId,
          requesterUid: request.auth.uid,
          requesterName: requester.displayName ?? requester.email ?? 'Usuario',
        })
      : { syncedMeetings: 0, missingMeetings: 0 };

    return { ok: true, ...syncResult };
  }
);

export const publishHospitalityScheduleByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true; syncedMeetings: number; missingMeetings: number }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = parsePayload(request.data);
    const requester = await getRequesterProfile(request.auth.uid);
    assertHospitalityManager(requester, payload.congregationId);
    await assertAdministrativeBillingAccess(payload.congregationId);

    const scheduleData = await getScheduleForPublish({
      congregationId: payload.congregationId,
      collectionName: 'hospitalitySchedules',
      scheduleId: payload.scheduleId,
    });
    await assertNoHospitalityOutgoingTalkConflicts({
      congregationId: payload.congregationId,
      scheduleId: payload.scheduleId,
      scheduleData,
    });
    await publishEligibleHospitalitySchedule({ ...payload, requesterUid: request.auth.uid });

    const syncResult = payload.syncMeetings
      ? await syncHospitalityScheduleToMeetings({
          congregationId: payload.congregationId,
          scheduleId: payload.scheduleId,
          requesterUid: request.auth.uid,
        })
      : { syncedMeetings: 0, missingMeetings: 0 };

    return { ok: true, ...syncResult };
  }
);

// Unica puerta de cambio para asignaciones de una lista de hospitalidad ya publicada:
// valida al sustituto, actualiza el item y re-sincroniza solo la reunion afectada en
// una escritura atomica (batch). El editor de reuniones sigue bloqueado para estos roles.
export const substituteHospitalityAssignmentByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true; meetingSynced: boolean }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = parseSubstitutePayload(request.data);
    const requester = await getRequesterProfile(request.auth.uid);
    assertHospitalityManager(requester, payload.congregationId);
    await assertAdministrativeBillingAccess(payload.congregationId);

    const scheduleRef = adminDb
      .collection('congregations')
      .doc(payload.congregationId)
      .collection('hospitalitySchedules')
      .doc(payload.scheduleId);
    const scheduleSnap = await scheduleRef.get();

    if (!scheduleSnap.exists) {
      throw new HttpsError('not-found', 'Lista no encontrada.');
    }

    const scheduleData = scheduleSnap.data() as FirestoreRecord;
    if (normalizeText(scheduleData.congregationId) !== payload.congregationId) {
      throw new HttpsError('permission-denied', 'La lista no pertenece a esta congregacion.');
    }
    if (scheduleData.status !== 'published') {
      throw new HttpsError(
        'failed-precondition',
        'Solo se pueden sustituir asignaciones de listas publicadas.'
      );
    }

    const itemRef = scheduleRef.collection('items').doc(payload.itemId);
    const itemSnap = await itemRef.get();

    if (!itemSnap.exists) {
      throw new HttpsError('not-found', 'Asignacion no encontrada.');
    }

    const itemRaw = itemSnap.data() as FirestoreRecord;
    if (itemRaw.status !== 'scheduled') {
      throw new HttpsError('failed-precondition', 'Solo se pueden sustituir asignaciones activas.');
    }

    const item = normalizeHospitalityItem(itemRaw);
    if (!item) {
      throw new HttpsError('failed-precondition', 'La asignacion no tiene datos validos.');
    }

    const newUserSnap = await adminDb.collection('users').doc(payload.newUserId).get();
    if (!newUserSnap.exists) {
      throw new HttpsError('not-found', 'El usuario sustituto no existe.');
    }

    const newUserData = newUserSnap.data() as FirestoreRecord;
    if (normalizeText(newUserData.congregationId) !== payload.congregationId) {
      throw new HttpsError(
        'failed-precondition',
        'El usuario sustituto no pertenece a esta congregacion.'
      );
    }
    if (!resolveIsActive(newUserData)) {
      throw new HttpsError('failed-precondition', 'El usuario sustituto esta inactivo.');
    }
    if (!isHospitalityEligible(newUserData, item.roleKey, item.meetingType)) {
      throw new HttpsError(
        'failed-precondition',
        'El usuario sustituto no está autorizado para este puesto.'
      );
    }

    const newUserName =
      normalizeText(newUserData.displayName) ?? normalizeText(newUserData.email) ?? 'Usuario';

    if (item.meetingType === 'weekend') {
      await assertNoSingleHospitalitySubstitutionConflict({
        congregationId: payload.congregationId,
        meetingDate: item.meetingDate,
        newUserId: payload.newUserId,
        newUserName,
      });
    }

    let meetingDoc = await findMeetingForDateAndType({
      congregationId: payload.congregationId,
      meetingDate: item.meetingDate,
      meetingType: item.meetingType,
      preferredMeetingId: item.meetingId,
    });
    if (!meetingDoc && item.meetingId) {
      const preferredRef = adminDb.collection('congregations').doc(payload.congregationId)
        .collection('meetings').doc(item.meetingId);
      const preferred = await preferredRef.get();
      if (preferred.exists) meetingDoc = preferred;
    }
    const meetingRef = meetingDoc?.ref;
    const lockRef = hospitalityMeetingLockRef(
      payload.congregationId, item.meetingId ?? '', item.meetingDate, item.meetingType
    );
    const meetingSynced = await adminDb.runTransaction(async (transaction) => {
      const [lockSnapshot, scheduleCurrent, itemCurrent, siblingSnapshot, userCurrent, meetingCurrent, occupiedSnapshot] = await Promise.all([
        transaction.get(lockRef), transaction.get(scheduleRef), transaction.get(itemRef),
        transaction.get(scheduleRef.collection('items')
          .where('meetingDate', '==', item.meetingDate)
          .where('meetingType', '==', item.meetingType)
          .where('status', '==', 'scheduled')),
        transaction.get(adminDb.collection('users').doc(payload.newUserId)),
        meetingRef ? transaction.get(meetingRef) : Promise.resolve(undefined),
        item.meetingId ? transaction.get(scheduledHospitalityItemsForMeeting(payload.congregationId, item.meetingId)) : Promise.resolve(undefined),
      ]);
      if (!scheduleCurrent.exists || scheduleCurrent.get('status') !== 'published') {
        throw new HttpsError('failed-precondition', 'La lista ya no esta publicada.');
      }
      if (!itemCurrent.exists || itemCurrent.get('status') !== 'scheduled') {
        throw new HttpsError('not-found', 'Asignacion no encontrada.');
      }
      if (!userCurrent.exists || normalizeText(userCurrent.get('congregationId')) !== payload.congregationId
          || !resolveIsActive(userCurrent.data() as FirestoreRecord)
          || !isHospitalityEligible(userCurrent.data() as FirestoreRecord, item.roleKey, item.meetingType)) {
        throw new HttpsError('failed-precondition', 'El usuario sustituto ya no es elegible.');
      }
      const meetingData = meetingCurrent?.exists ? meetingCurrent.data() as FirestoreRecord : undefined;
      assertProgramAvailability(meetingData, item.roleKey, payload.newUserId);
      const isLegacyChairman = !normalizeText(meetingData?.chairmanUserId)
        && normalizeComparableText(meetingData?.chairman) === normalizeComparableText(newUserName);
      if (meetingCurrent?.exists && (
        normalizeText(meetingData?.chairmanUserId) === payload.newUserId || isLegacyChairman
      )) {
        throw new HttpsError('failed-precondition', 'La persona dirige esta reunion y no puede recibir otra asignacion operativa.');
      }
      const siblings = siblingSnapshot.docs.map((doc) => ({
        id: doc.id, item: normalizeHospitalityItem(doc.data() as FirestoreRecord),
      })).filter((entry): entry is { id: string; item: HospitalityScheduleItem } => entry.item !== null);
      const conflict = siblings.find((entry) => entry.id !== payload.itemId && entry.item.userId === payload.newUserId);
      if (conflict) throw new HttpsError('failed-precondition', 'La persona ya tiene una asignacion incompatible en esta reunion.');
      const otherScheduleConflict = occupiedSnapshot?.docs.some((doc) =>
        normalizeText((doc.data() as FirestoreRecord).scheduleId) !== payload.scheduleId
        && normalizeText((doc.data() as FirestoreRecord).userId) === payload.newUserId
      );
      if (otherScheduleConflict) throw new HttpsError('failed-precondition', 'La persona ya tiene una asignacion incompatible en esta reunion.');

      const updatedItems = siblings.map((entry) => entry.id === payload.itemId
        ? { ...entry.item, userId: payload.newUserId, userNameSnapshot: newUserName }
        : entry.item);
      await assertAvailable(transaction, scheduleRef.parent.parent!,
        [{ uid: payload.newUserId, date: item.meetingDate, name: newUserName }]);
      const profile = readParticipation(userCurrent.get('participation'));
      if (profile) await enforceParticipationLimits(transaction, scheduleRef.parent.parent!,
        [{ uid: payload.newUserId, date: item.meetingDate, profile }], { itemPath: itemRef.path });
      transaction.update(itemRef, {
        userId: payload.newUserId, userNameSnapshot: newUserName, automatic: FieldValue.delete(),
        updatedBy: request.auth!.uid, updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(lockRef, {
        revision: lockSnapshot.exists && typeof lockSnapshot.get('revision') === 'number'
          ? (lockSnapshot.get('revision') as number) + 1 : 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (meetingRef && meetingCurrent?.exists) {
        const meetingData = meetingCurrent.data() as FirestoreRecord;
        const sections = applyHospitalityItemsToMeetingSections(meetingData, updatedItems, item.meetingType);
        const isPlanningSkeleton = normalizeText(meetingData.origin) === 'hospitalityPlanning' || meetingRef.id.startsWith('planning-');
        const updatePayload: FirestoreRecord = {
          sections, assignedUserIds: collectAssignedUserIdsFromSections(sections),
          updatedAt: FieldValue.serverTimestamp(), updatedBy: request.auth!.uid,
        };
        if (isPlanningSkeleton) updatePayload.publicationStatus = 'awaiting_assignments';
        transaction.update(meetingRef, updatePayload);
      }
      return Boolean(meetingRef && meetingCurrent?.exists);
    });

    return { ok: true, meetingSynced };
  }
);

// Camino separado para una celda publicada que no tenia item persistido (listas
// heredadas). No se reutiliza substitute: ahi itemId debe existir por contrato.
export const assignHospitalityAssignmentByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true; itemId: string; meetingSynced: boolean }> => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    const payload = parseAssignPayload(request.data);
    const requester = await getRequesterProfile(request.auth.uid);
    assertHospitalityManager(requester, payload.congregationId);
    await assertAdministrativeBillingAccess(payload.congregationId);
    const scheduleRef = adminDb.collection('congregations').doc(payload.congregationId)
      .collection('hospitalitySchedules').doc(payload.scheduleId);
    const schedule = await scheduleRef.get();
    if (!schedule.exists) throw new HttpsError('not-found', 'Lista no encontrada.');
    const scheduleData = schedule.data() as FirestoreRecord;
    if (normalizeText(scheduleData.congregationId) !== payload.congregationId || scheduleData.status !== 'published') {
      throw new HttpsError('failed-precondition', 'La lista publicada no es valida para esta asignacion.');
    }

    if (payload.meetingDate < normalizeText(scheduleData.startDate)! || payload.meetingDate > normalizeText(scheduleData.endDate)!) {
      throw new HttpsError('failed-precondition', 'La fecha no pertenece al rango de la lista.');
    }
    const meeting = await adminDb.collection('congregations').doc(payload.congregationId)
      .collection('meetings').doc(payload.meetingId).get();
    if (!meeting.exists || !isPreferredMeetingMatch({ data: meeting.data() as FirestoreRecord, requestedDateRange: dayRange(payload.meetingDate), meetingType: payload.meetingType })) {
      throw new HttpsError('failed-precondition', 'La reunion no coincide con la asignacion.');
    }
    const user = await adminDb.collection('users').doc(payload.newUserId).get();
    const userData = user.data() as FirestoreRecord | undefined;
    if (!user.exists || !userData || normalizeText(userData.congregationId) !== payload.congregationId || !resolveIsActive(userData) || !isHospitalityEligible(userData, payload.roleKey, payload.meetingType)) {
      throw new HttpsError('failed-precondition', 'El usuario no es elegible para esta asignacion.');
    }
    const itemId = hospitalityScheduleItemDocId(payload.meetingId, payload.roleKey);
    const itemRef = scheduleRef.collection('items').doc(itemId);
    const meetingRef = adminDb.collection('congregations').doc(payload.congregationId)
      .collection('meetings').doc(payload.meetingId);
    const lockRef = hospitalityMeetingLockRef(payload.congregationId, payload.meetingId, payload.meetingDate, payload.meetingType);
    const item: HospitalityScheduleItem = {
      meetingId: payload.meetingId, meetingDate: payload.meetingDate, meetingType: payload.meetingType,
      roleKey: payload.roleKey, roleLabel: HOSPITALITY_ROLE_LABELS[payload.roleKey], userId: payload.newUserId,
      userNameSnapshot: normalizeText(userData.displayName) ?? normalizeText(userData.email) ?? 'Usuario',
    };
    const meetingSynced = await adminDb.runTransaction(async (transaction) => {
      const [lockSnapshot, scheduleCurrent, itemCurrent, meetingCurrent, userCurrent, siblings, occupied] = await Promise.all([
        transaction.get(lockRef), transaction.get(scheduleRef), transaction.get(itemRef),
        transaction.get(meetingRef), transaction.get(adminDb.collection('users').doc(payload.newUserId)),
        transaction.get(scheduleRef.collection('items').where('meetingDate', '==', item.meetingDate)
          .where('meetingType', '==', item.meetingType).where('status', '==', 'scheduled')),
        transaction.get(scheduledHospitalityItemsForMeeting(payload.congregationId, payload.meetingId)),
      ]);
      if (!scheduleCurrent.exists || scheduleCurrent.get('status') !== 'published') {
        throw new HttpsError('failed-precondition', 'La lista ya no esta publicada.');
      }
      if (itemCurrent.exists) throw new HttpsError('already-exists', 'La asignacion ya existe; actualiza la lista antes de sustituirla.');
      if (!meetingCurrent.exists || !isPreferredMeetingMatch({ data: meetingCurrent.data() as FirestoreRecord, requestedDateRange: dayRange(payload.meetingDate), meetingType: payload.meetingType })) {
        throw new HttpsError('failed-precondition', 'La reunion ya no coincide con la asignacion.');
      }
      if (!userCurrent.exists || normalizeText(userCurrent.get('congregationId')) !== payload.congregationId
          || !resolveIsActive(userCurrent.data() as FirestoreRecord) || !isHospitalityEligible(userCurrent.data() as FirestoreRecord, payload.roleKey, payload.meetingType)) {
        throw new HttpsError('failed-precondition', 'El usuario ya no es elegible para esta asignacion.');
      }
      const meetingData = meetingCurrent.data() as FirestoreRecord;
      assertProgramAvailability(meetingData, item.roleKey, payload.newUserId);
      const isLegacyChairman = !normalizeText(meetingData.chairmanUserId)
        && normalizeComparableText(meetingData.chairman) === normalizeComparableText(userCurrent.get('displayName'));
      if (normalizeText(meetingData.chairmanUserId) === payload.newUserId || isLegacyChairman) {
        throw new HttpsError('failed-precondition', 'La persona dirige esta reunion y no puede recibir otra asignacion operativa.');
      }
      if (siblings.docs.some((doc) => normalizeText((doc.data() as FirestoreRecord).userId) === payload.newUserId)) {
        throw new HttpsError('failed-precondition', 'La persona ya tiene una asignacion incompatible en esta reunion.');
      }
      if (occupied.docs.some((doc) => normalizeText((doc.data() as FirestoreRecord).scheduleId) !== payload.scheduleId
          && normalizeText((doc.data() as FirestoreRecord).userId) === payload.newUserId)) {
        throw new HttpsError('failed-precondition', 'La persona ya tiene una asignacion incompatible en esta reunion.');
      }
      const existingItems = siblings.docs.map((doc) => normalizeHospitalityItem(doc.data() as FirestoreRecord))
        .filter((value): value is HospitalityScheduleItem => value !== null);
      const sections = applyHospitalityItemsToMeetingSections(meetingCurrent.data() as FirestoreRecord, [...existingItems, item], item.meetingType);
      const isPlanningSkeleton = normalizeText((meetingCurrent.data() as FirestoreRecord).origin) === 'hospitalityPlanning' || meetingRef.id.startsWith('planning-');
      const meetingUpdate: FirestoreRecord = { sections, assignedUserIds: collectAssignedUserIdsFromSections(sections), updatedAt: FieldValue.serverTimestamp(), updatedBy: request.auth!.uid };
      if (isPlanningSkeleton) meetingUpdate.publicationStatus = 'awaiting_assignments';
      await assertAvailable(transaction, scheduleRef.parent.parent!,
        [{ uid: payload.newUserId, date: item.meetingDate, name: item.userNameSnapshot }]);
      const profile = readParticipation(userCurrent.get('participation'));
      if (profile) await enforceParticipationLimits(transaction, scheduleRef.parent.parent!,
        [{ uid: payload.newUserId, date: item.meetingDate, profile }], { itemPath: itemRef.path });
      transaction.create(itemRef, { ...item, congregationId: payload.congregationId, scheduleId: payload.scheduleId, status: 'scheduled', createdBy: request.auth!.uid, updatedBy: request.auth!.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      transaction.update(meetingRef, meetingUpdate);
      transaction.set(lockRef, { revision: lockSnapshot.exists && typeof lockSnapshot.get('revision') === 'number' ? (lockSnapshot.get('revision') as number) + 1 : 1, updatedAt: FieldValue.serverTimestamp() });
      return true;
    });
    return { ok: true, itemId, meetingSynced };
  }
);

// =============================================================================
// BORRADOR Y ARCHIVADO (R2.C) — cierra la escritura directa desde cliente para
// hospitalitySchedules. El repositorio del front (Ronda 3) debe migrar de
// addDoc/updateDoc/writeBatch a estos dos callables.
// =============================================================================

type SaveHospitalityScheduleDraftPayload = {
  congregationId?: unknown;
  scheduleId?: unknown;
  title?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  optionalRoles?: unknown;
  items?: unknown;
  expectedRevision?: unknown;
};

type SaveHospitalityScheduleDraftItemInput = {
  meetingId: string;
  meetingDate: string;
  meetingType: HospitalityMeetingType;
  roleKey: HospitalityRoleKey;
  userId: string;
  automatic?: true;
};

type SaveHospitalityScheduleDraftDroppedItem = {
  meetingDate: string;
  roleKey: string;
  userId: string;
  reason: string;
};

type SaveHospitalityScheduleDraftResult = {
  ok: true;
  scheduleId: string;
  created: boolean;
  savedItems: number;
  droppedItems: SaveHospitalityScheduleDraftDroppedItem[];
  startDate: string;
  endDate: string;
  draftRevision: number;
};

const parseOptionalRoles = (value: unknown): { microphoneThree: boolean; attendantExtra: boolean } => {
  const record = asRecord(value);
  return {
    microphoneThree: record?.microphoneThree === true,
    attendantExtra: record?.attendantExtra === true,
  };
};

const parseSaveHospitalityScheduleDraftItems = (
  value: unknown
): SaveHospitalityScheduleDraftItemInput[] => {
  if (!Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'items debe ser una lista.');
  }

  return value.map((raw, index) => {
    const record = asRecord(raw);
    const meetingId = normalizeText(record?.meetingId);
    const meetingDate = normalizeText(record?.meetingDate);
    const meetingType =
      record?.meetingType === 'midweek' || record?.meetingType === 'weekend'
        ? record.meetingType
        : undefined;
    const roleKey = isHospitalityRoleKey(record?.roleKey) ? record.roleKey : undefined;
    const userId = normalizeText(record?.userId);

    if (!meetingId || !meetingDate || !parseDateKey(meetingDate) || !meetingType || !roleKey || !userId) {
      throw new HttpsError('invalid-argument', `items[${index}] tiene datos invalidos.`);
    }

    return {
      meetingId, meetingDate, meetingType, roleKey, userId,
      ...(record?.automatic === true ? { automatic: true as const } : {}),
    };
  });
};

const parseSaveHospitalityScheduleDraftPayload = (
  raw: unknown
): {
  congregationId: string;
  scheduleId?: string;
  title: string;
  startDateKey: string;
  endDateKey: string;
  optionalRoles: { microphoneThree: boolean; attendantExtra: boolean };
  items: SaveHospitalityScheduleDraftItemInput[];
  expectedRevision: ExpectedDraftRevision;
} => {
  const data = raw as SaveHospitalityScheduleDraftPayload;
  const congregationId = normalizeText(data?.congregationId);
  const scheduleId = normalizeText(data?.scheduleId);
  const title = normalizeText(data?.title);
  const startDateKey = normalizeText(data?.startDate);
  const endDateKey = normalizeText(data?.endDate);

  if (!congregationId || !title || !startDateKey || !endDateKey) {
    throw new HttpsError(
      'invalid-argument',
      'congregationId, title, startDate y endDate son obligatorios.'
    );
  }
  if (title.length > 120) {
    throw new HttpsError('invalid-argument', 'El titulo no puede superar 120 caracteres.');
  }

  return {
    congregationId,
    scheduleId,
    title,
    startDateKey,
    endDateKey,
    optionalRoles: parseOptionalRoles(data?.optionalRoles),
    items: parseSaveHospitalityScheduleDraftItems(data?.items),
    expectedRevision: parseExpectedDraftRevision(data?.expectedRevision),
  };
};

/**
 * Control optimista de versiones del borrador:
 * - `undefined`: cliente antiguo, se guarda sin comprobar.
 * - `null`: el cliente cree que crea un borrador nuevo para el rango.
 * - número: revisión del borrador que el cliente cargó.
 */
type ExpectedDraftRevision = number | null | undefined;

const parseExpectedDraftRevision = (value: unknown): ExpectedDraftRevision => {
  if (value === undefined || value === null) return value;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  throw new HttpsError('invalid-argument', 'expectedRevision invalido.');
};

export const readDraftRevision = (data: FirestoreRecord | undefined): number =>
  typeof data?.draftRevision === 'number' && Number.isInteger(data.draftRevision) ? data.draftRevision : 0;

export const assertExpectedDraftRevision = (
  expected: ExpectedDraftRevision,
  current: FirestoreRecord | undefined
): void => {
  if (expected === undefined) return;
  const stale = current === undefined ? expected !== null : expected !== readDraftRevision(current);
  if (stale) {
    throw new HttpsError(
      'aborted',
      'Otro encargado guardó esta lista mientras la editabas. Recarga la lista para ver sus cambios antes de guardar.'
    );
  }
};

export const hospitalityScheduleItemDocId = (meetingId: string, roleKey: string): string =>
  `${meetingId}-${roleKey}`;

const hospitalityMeetingLockRef = (congregationId: string, meetingId: string, dateKey: string, type: HospitalityMeetingType) =>
  adminDb.collection('congregations').doc(congregationId)
    .collection('hospitalityPlanningLocks').doc(`${meetingId || dateKey}-${type}`);

const scheduledHospitalityItemsForMeeting = (congregationId: string, meetingId: string) =>
  adminDb.collectionGroup('items')
    .where('congregationId', '==', congregationId)
    .where('meetingId', '==', meetingId)
    .where('status', '==', 'scheduled');

const assertNoDuplicateHospitalityAssignees = (
  items: Array<Pick<HospitalityScheduleItem, 'meetingId' | 'meetingDate' | 'meetingType' | 'roleKey' | 'userId' | 'userNameSnapshot'>>,
  chairmanByMeetingId: Map<string, { userId?: string; name?: string }>
): void => {
  const seen = new Map<string, Map<string, HospitalityRoleKey>>();
  for (const item of items) {
    const meetingKey = item.meetingId || `${item.meetingDate}::${item.meetingType}`;
    const assignments = seen.get(meetingKey) ?? new Map<string, HospitalityRoleKey>();
    const previousRole = assignments.get(item.userId);
    if (previousRole) {
      throw new HttpsError('failed-precondition', 'La persona ya tiene una asignacion incompatible en esta reunion.');
    }
    const chairman = chairmanByMeetingId.get(meetingKey);
    const legacyNameMatch = !chairman?.userId
      && Boolean(chairman?.name)
      && normalizeComparableText(chairman?.name) === normalizeComparableText(item.userNameSnapshot);
    if ((chairman?.userId === item.userId || legacyNameMatch) && item.roleKey !== 'chairman') {
      throw new HttpsError('failed-precondition', 'La persona dirige esta reunion y no puede recibir otra asignacion operativa.');
    }
    assignments.set(item.userId, item.roleKey);
    seen.set(meetingKey, assignments);
  }
};

// Unica puerta de escritura para borradores de hospitalidad: crea o reutiliza el
// borrador del rango solicitado (evita duplicados cuando el cliente guarda varias
// veces seguidas sin recargar), valida cada asignacion contra el usuario real
// antes de escribir nada, y cancela las asignaciones previas que ya no vienen en
// el payload. Gate de Editor: opera exclusivamente sobre `status === 'draft'`,
// nunca sobre listas publicadas -- esa frontera la marca
// archiveHospitalityScheduleByManager / publishHospitalityScheduleByManager.
export const saveHospitalityScheduleDraftByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<SaveHospitalityScheduleDraftResult> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const requesterUid = request.auth.uid;
    const payload = parseSaveHospitalityScheduleDraftPayload(request.data);
    const requester = await getRequesterProfile(requesterUid);
    assertHospitalityEditor(requester, payload.congregationId);
    await assertAdministrativeBillingAccess(payload.congregationId);

    const window = parsePlanningWindow(payload.startDateKey, payload.endDateKey);
    const schedulesRef = adminDb
      .collection('congregations')
      .doc(payload.congregationId)
      .collection('hospitalitySchedules');

    // --- Resolucion del schedule (solo lectura; nada se escribe todavia) ---
    let scheduleRef: DocumentReference;
    let created: boolean;
    let existingScheduleData: FirestoreRecord | undefined;

    if (payload.scheduleId) {
      scheduleRef = schedulesRef.doc(payload.scheduleId);
      const snap = await scheduleRef.get();
      if (!snap.exists) {
        throw new HttpsError('not-found', 'Lista no encontrada.');
      }
      const data = snap.data() as FirestoreRecord;
      if (normalizeText(data.congregationId) !== payload.congregationId) {
        throw new HttpsError('permission-denied', 'La lista no pertenece a esta congregacion.');
      }
      if (data.status !== 'draft') {
        throw new HttpsError('failed-precondition', 'Solo se pueden guardar borradores.');
      }
      existingScheduleData = data;
      created = false;
    } else {
      const matchSnap = await schedulesRef
        .where('status', '==', 'draft')
        .where('startDate', '==', payload.startDateKey)
        .where('endDate', '==', payload.endDateKey)
        .limit(1)
        .get();

      if (!matchSnap.empty) {
        scheduleRef = matchSnap.docs[0].ref;
        existingScheduleData = matchSnap.docs[0].data() as FirestoreRecord;
        created = false;
      } else {
        scheduleRef = schedulesRef.doc();
        created = true;
      }
    }

    // --- Validar TODOS los items antes de escribir nada ---
    const userIds = Array.from(new Set(payload.items.map((item) => item.userId)));
    const [userSnaps, unavailability] = await Promise.all([
      Promise.all(userIds.map((userId) => adminDb.collection('users').doc(userId).get())),
      readUnavailability(schedulesRef.parent!, userIds),
    ]);
    const usersById = new Map(
      userSnaps.filter((snap) => snap.exists).map((snap) => [snap.id, snap.data() as FirestoreRecord])
    );

    const droppedItems: SaveHospitalityScheduleDraftDroppedItem[] = [];
    const validItems: (SaveHospitalityScheduleDraftItemInput & { userNameSnapshot: string })[] = [];

    for (const item of payload.items) {
      const userData = usersById.get(item.userId);
      const drop = (reason: string): void => {
        droppedItems.push({
          meetingDate: item.meetingDate,
          roleKey: item.roleKey,
          userId: item.userId,
          reason,
        });
      };

      if (!userData) {
        drop('El usuario no existe.');
        continue;
      }
      if (normalizeText(userData.congregationId) !== payload.congregationId) {
        drop('El usuario no pertenece a esta congregacion.');
        continue;
      }
      if (!resolveIsActive(userData)) {
        drop('El usuario esta inactivo.');
        continue;
      }
      if (!isHospitalityEligible(userData, item.roleKey, item.meetingType)) {
        drop('El usuario no está autorizado para este puesto.');
        continue;
      }
      if (isUnavailableOn(unavailability.get(item.userId) ?? [], item.meetingDate)) {
        drop('La persona no está disponible en esa fecha.');
        continue;
      }

      validItems.push({
        ...item,
        userNameSnapshot: normalizeText(userData.displayName) ?? normalizeText(userData.email) ?? 'Usuario',
      });
    }

    if (validItems.length === 0) {
      throw new HttpsError('failed-precondition', 'Ningun elemento de la lista es valido.');
    }

    const meetingIds = Array.from(new Set(validItems.map((item) => item.meetingId)));
    const meetingRefs = meetingIds.map((meetingId) => adminDb.collection('congregations')
      .doc(payload.congregationId).collection('meetings').doc(meetingId));
    const lockRefs = Array.from(new Map(validItems.map((item) => [
      item.meetingId,
      hospitalityMeetingLockRef(payload.congregationId, item.meetingId, item.meetingDate, item.meetingType),
    ])).values());
    const validUserIds = Array.from(new Set(validItems.map((item) => item.userId)));

    // La transaccion comparte un lock por reunion con altas/sustituciones
    // publicadas. Esto serializa escritores concurrentes; cada reintento vuelve
    // a comprobar el documento de lista y los ocupantes bajo el lock.
    const itemsRef = scheduleRef.collection('items');
    const totalMeetings = new Set(validItems.map((item) => item.meetingId)).size;
    let nextDraftRevision = 1;
    await adminDb.runTransaction(async (transaction) => {
      const scheduleSnapshot = created ? null : await transaction.get(scheduleRef);
      if (scheduleSnapshot && (!scheduleSnapshot.exists || scheduleSnapshot.get('status') !== 'draft')) {
        throw new HttpsError('failed-precondition', 'Solo se pueden guardar borradores.');
      }
      const currentScheduleData = scheduleSnapshot?.data() as FirestoreRecord | undefined;
      assertExpectedDraftRevision(payload.expectedRevision, currentScheduleData);
      nextDraftRevision = readDraftRevision(currentScheduleData) + 1;
      const existingItemsSnapshot = created ? null : await transaction.get(itemsRef);
      const currentItems = existingItemsSnapshot?.docs ?? [];
      const [lockSnapshots, meetingSnapshots, occupiedSnapshots, currentUserSnapshots] = await Promise.all([
        Promise.all(lockRefs.map((ref) => transaction.get(ref))),
        Promise.all(meetingRefs.map((ref) => transaction.get(ref))),
        Promise.all(meetingIds.map((meetingId) => transaction.get(
          scheduledHospitalityItemsForMeeting(payload.congregationId, meetingId)
        ))),
        Promise.all(validUserIds.map((userId) => transaction.get(adminDb.collection('users').doc(userId)))),
      ]);
      const currentUsersById = new Map(currentUserSnapshots.filter((snapshot) => snapshot.exists)
        .map((snapshot) => [snapshot.id, snapshot.data() as FirestoreRecord]));
      for (const item of validItems) {
        const user = currentUsersById.get(item.userId);
        if (!user || normalizeText(user.congregationId) !== payload.congregationId
            || !resolveIsActive(user) || !isHospitalityEligible(user, item.roleKey, item.meetingType)) {
          throw new HttpsError('failed-precondition', 'Una persona asignada ya no es elegible.');
        }
      }
      const meetingsById = new Map(meetingSnapshots.map(snapshot => [snapshot.id, snapshot.data()]));
      for (const item of validItems) assertProgramAvailability(meetingsById.get(item.meetingId), item.roleKey, item.userId);
      const chairByMeetingId = new Map<string, { userId?: string; name?: string }>();
      meetingIds.forEach((id, index) => chairByMeetingId.set(
        id,
        meetingSnapshots[index].exists
          ? {
              userId: normalizeText((meetingSnapshots[index].data() as FirestoreRecord).chairmanUserId),
              name: normalizeText((meetingSnapshots[index].data() as FirestoreRecord).chairman),
            }
          : {}
      ));
      const assignmentsFromOtherSchedules = occupiedSnapshots.flatMap((snapshot) => snapshot.docs
        .filter((doc) => normalizeText((doc.data() as FirestoreRecord).scheduleId) !== scheduleRef.id)
        .map((doc) => normalizeHospitalityItem(doc.data() as FirestoreRecord))
        .filter((item): item is HospitalityScheduleItem => item !== null));
      assertNoDuplicateHospitalityAssignees([...assignmentsFromOtherSchedules, ...validItems], chairByMeetingId);

      const existingItemsById = new Map(currentItems.map((doc) => [doc.id, doc.data() as FirestoreRecord]));
      const nextItemIds = new Set<string>();
      for (const item of validItems) {
        const itemId = hospitalityScheduleItemDocId(item.meetingId, item.roleKey);
        nextItemIds.add(itemId);
        const existingItem = existingItemsById.get(itemId);
        transaction.set(itemsRef.doc(itemId), {
          congregationId: payload.congregationId,
          scheduleId: scheduleRef.id,
          meetingId: item.meetingId,
          meetingDate: item.meetingDate,
          meetingType: item.meetingType,
          roleKey: item.roleKey,
          roleLabel: HOSPITALITY_ROLE_LABELS[item.roleKey],
          userId: item.userId,
          userNameSnapshot: item.userNameSnapshot,
          ...(item.automatic ? { automatic: true } : {}),
          status: 'scheduled',
          createdBy: normalizeText(existingItem?.createdBy) ?? requesterUid,
          updatedBy: requesterUid,
          createdAt: existingItem?.createdAt ?? FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      existingItemsById.forEach((data, itemId) => {
        if (nextItemIds.has(itemId) || data.status !== 'scheduled') return;
        transaction.update(itemsRef.doc(itemId), {
          status: 'cancelled', updatedBy: requesterUid, updatedAt: FieldValue.serverTimestamp(),
        });
      });
      lockRefs.forEach((ref, index) => transaction.set(ref, {
        revision: lockSnapshots[index].exists && typeof lockSnapshots[index].get('revision') === 'number'
          ? (lockSnapshots[index].get('revision') as number) + 1 : 1,
        updatedAt: FieldValue.serverTimestamp(),
      }));
      transaction.set(scheduleRef, {
        congregationId: payload.congregationId,
        title: payload.title,
        startDate: payload.startDateKey,
        endDate: payload.endDateKey,
        monthIds: window.monthIds,
        totalMeetings,
        status: 'draft',
        optionalRoles: payload.optionalRoles,
        draftRevision: nextDraftRevision,
        createdBy: created ? requesterUid : (normalizeText(existingScheduleData?.createdBy) ?? requesterUid),
        createdAt: created ? FieldValue.serverTimestamp() : (existingScheduleData?.createdAt ?? FieldValue.serverTimestamp()),
        updatedBy: requesterUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return {
      ok: true,
      scheduleId: scheduleRef.id,
      created,
      savedItems: validItems.length,
      droppedItems,
      startDate: payload.startDateKey,
      endDate: payload.endDateKey,
      draftRevision: nextDraftRevision,
    };
  }
);

type ArchiveHospitalitySchedulePayload = {
  congregationId?: unknown;
  scheduleId?: unknown;
};

const parseArchiveHospitalitySchedulePayload = (
  raw: unknown
): { congregationId: string; scheduleId: string } => {
  const data = raw as ArchiveHospitalitySchedulePayload;
  const congregationId = normalizeText(data?.congregationId);
  const scheduleId = normalizeText(data?.scheduleId);

  if (!congregationId || !scheduleId) {
    throw new HttpsError('invalid-argument', 'congregationId y scheduleId son obligatorios.');
  }

  return { congregationId, scheduleId };
};

// Materializa el "borrar lista" del contrato (§0.3): soft-delete via
// status: 'archived'. Gate diferenciado (§0.2): un borrador lo archiva el
// Editor; una lista publicada solo el Manager. NO revierte las secciones ya
// sincronizadas en las reuniones -- la UI (R3.E) debe advertirlo en el texto de
// confirmacion antes de llamar a este callable.
export const archiveHospitalityScheduleByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ ok: true; cancelledItems: number }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const requesterUid = request.auth.uid;
    const payload = parseArchiveHospitalitySchedulePayload(request.data);
    const requester = await getRequesterProfile(requesterUid);
    assertHospitalityEditor(requester, payload.congregationId);
    await assertAdministrativeBillingAccess(payload.congregationId);

    const scheduleRef = adminDb
      .collection('congregations')
      .doc(payload.congregationId)
      .collection('hospitalitySchedules')
      .doc(payload.scheduleId);
    const scheduleSnap = await scheduleRef.get();

    if (!scheduleSnap.exists) {
      throw new HttpsError('not-found', 'Lista no encontrada.');
    }

    const scheduleData = scheduleSnap.data() as FirestoreRecord;
    if (normalizeText(scheduleData.congregationId) !== payload.congregationId) {
      throw new HttpsError('permission-denied', 'La lista no pertenece a esta congregacion.');
    }

    if (scheduleData.status === 'published') {
      assertHospitalityManager(requester, payload.congregationId);
    }

    if (scheduleData.status === 'archived') {
      return { ok: true, cancelledItems: 0 };
    }

    const itemsSnap = await scheduleRef.collection('items').where('status', '==', 'scheduled').get();
    const batch = adminDb.batch();

    batch.update(scheduleRef, {
      status: 'archived',
      updatedBy: requesterUid,
      updatedAt: FieldValue.serverTimestamp(),
    });

    itemsSnap.docs.forEach((doc) => {
      batch.update(doc.ref, {
        status: 'cancelled',
        updatedBy: requesterUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    await batch.commit();

    return { ok: true, cancelledItems: itemsSnap.size };
  }
);

export const getHospitalityPlanningAvailability = onCall({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  const congregationId = normalizeText(request.data?.congregationId);
  if (!congregationId) throw new HttpsError('invalid-argument', 'Falta la congregación.');
  const requester = await getRequesterProfile(request.auth.uid);
  const managesTalks = requester.congregationId === congregationId && [requester, ...(requester.serviceAssignments ?? []).map(assignment => ({
    servicePosition: assignment.position, serviceDepartment: assignment.department,
  }))].some(assignment => assignment.servicePosition === 'encargado' && assignment.serviceDepartment === 'discursos');
  if (!managesTalks) assertHospitalityEditor(requester, congregationId);
  await assertCongregationAccess(congregationId);
  const window = parsePlanningWindow(String(request.data.startDate), String(request.data.endDate));
  const previousMonth = new Date(window.startDate.getFullYear(), window.startDate.getMonth() - 1, 1);
  const lastDay = new Date(window.endDate.getFullYear(), window.endDate.getMonth() + 1, 0);
  const endOfLastWeek = getWeekEndDateKey(getWeekStartDateKey(formatDateKey(lastDay)));
  const months = [formatDateKey(previousMonth).slice(0, 7), ...window.monthIds];
  const congregation = adminDb.collection('congregations').doc(congregationId);
  const [schedules, talks, absences] = await Promise.all([
    congregation.collection('hospitalitySchedules').where('monthIds', 'array-contains-any', months).get(),
    congregation.collection('outgoingTalks').where('talkDate', '>=', formatDateKey(previousMonth))
      .where('talkDate', '<=', endOfLastWeek).get(),
    congregation.collection('unavailability').where('lastEndDate', '>=', formatDateKey(window.startDate)).get(),
  ]);
  const included = schedules.docs.filter(doc => doc.id !== request.data.scheduleId
    && (doc.get('status') === 'published' || doc.get('publishedAt')));
  const lists = await Promise.all(included.map(doc => doc.ref.collection('items').get()));
  const history = lists.flatMap(list => list.docs.filter(item => item.get('status') !== 'cancelled')
    .map(item => ({ uid: item.get('userId') as string, date: item.get('meetingDate') as string, weekend: item.get('meetingType') === 'weekend' })));
  const outgoingTalks = [];
  for (const talk of talks.docs) {
    const uid = talk.get('speakerUserId');
    if (talk.get('status') !== 'cancelled') history.push({ uid, date: talk.get('talkDate'), weekend: true });
    if (talk.get('status') === 'scheduled') outgoingTalks.push({ speakerUserId: uid,
      weekStartDate: talk.get('weekStartDate'), weekEndDate: talk.get('weekEndDate'), status: 'scheduled' as const });
  }
  const [firstDay, finalDay] = [formatDateKey(window.startDate), formatDateKey(window.endDate)];
  const unavailable = absences.docs.flatMap(doc => readUnavailablePeriods(doc.get('periods'))
    .filter(period => period.endDate >= firstDay && period.startDate <= finalDay)
    .map(period => ({ uid: doc.id, ...period })));
  return { history, outgoingTalks, unavailable };
});
