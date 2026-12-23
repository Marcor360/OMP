import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { adminDb } from './config/firebaseAdmin.js';
import { getRequesterProfile, type RequesterProfile } from './planning-schedules/permissions.js';
import { unavailabilityRef } from './planning-schedules/unavailability.js';
import { getPermissionsFromServiceAssignments, mergePermissions } from './shared/derived-permissions.js';
import { eventDay, isEventDay } from './shared/event-planning.js';
import { hasPermission } from './shared/permissions.js';
import {
  addUnavailablePeriod,
  MAX_UNAVAILABLE_PERIODS,
  readUnavailablePeriods,
  type UnavailablePeriod,
} from './shared/unavailability.js';
import { assertAdministrativeBillingAccess, assertCongregationAccess } from './users/authorization.js';

const MAX_YEARS_AHEAD = 2;

/**
 * Quien asigna personas puede marcar ausencias ajenas. Espejo de
 * canManageUnavailability() en src/utils/permissions/permissions.ts y de
 * isUnavailabilityManager() en rules_src/03-roles-and-managers.rules.
 */
export const canManageUnavailability = (requester: RequesterProfile): boolean => {
  const permissions = mergePermissions(
    requester.permissions, requester.derivedPermissions, getPermissionsFromServiceAssignments(requester)
  );
  const can = (department: string, action: string) => hasPermission({ permissions }, department, action);
  return requester.role === 'admin'
    || can('acomodadores_microfonos', 'edit')
    || ['reuniones', 'asignaciones'].some(department => can(department, 'create') && can(department, 'edit'));
};

const parsePeriod = (data: Record<string, unknown>): UnavailablePeriod => {
  const { startDate, endDate } = data;
  if (!isEventDay(startDate) || !isEventDay(endDate) || startDate > endDate) {
    throw new HttpsError('invalid-argument', 'Las fechas de la ausencia no son válidas.');
  }
  return { startDate, endDate };
};

/** Resuelve a quien pertenece la ausencia; sin userId es la del propio solicitante. */
const resolveTarget = async (request: CallableRequest) => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
  const data = (request.data ?? {}) as Record<string, unknown>;
  const period = parsePeriod(data);
  const requester = await getRequesterProfile(request.auth.uid);
  const uid = data.userId === undefined ? request.auth.uid : data.userId;
  if (typeof uid !== 'string' || !uid || uid.includes('/')) {
    throw new HttpsError('invalid-argument', 'Solicitud invalida.');
  }
  if (uid !== request.auth.uid) {
    if (!canManageUnavailability(requester)) {
      throw new HttpsError('permission-denied', 'No tienes permisos para marcar ausencias de otras personas.');
    }
    await assertAdministrativeBillingAccess(requester.congregationId);
    const target = await adminDb.collection('users').doc(uid).get();
    if (target.get('congregationId') !== requester.congregationId) {
      throw new HttpsError('permission-denied', 'La persona no pertenece a tu congregación.');
    }
  } else {
    await assertCongregationAccess(requester.congregationId);
  }
  return {
    uid, period, requesterUid: request.auth.uid,
    congregationId: requester.congregationId,
    congregation: adminDb.collection('congregations').doc(requester.congregationId),
  };
};

type Target = Awaited<ReturnType<typeof resolveTarget>>;

/** Los periodos ya terminados se descartan en cada cambio. */
const updatePeriods = (
  target: Target, today: string, update: (current: UnavailablePeriod[]) => UnavailablePeriod[]
): Promise<UnavailablePeriod[]> => {
  const ref = unavailabilityRef(target.congregation, target.uid);
  return adminDb.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const current = readUnavailablePeriods(snapshot.get('periods')).filter(period => period.endDate >= today);
    const periods = update(current);
    if (!periods.length) {
      transaction.delete(ref);
      return periods;
    }
    transaction.set(ref, {
      congregationId: target.congregationId,
      userId: target.uid,
      periods,
      lastEndDate: periods[periods.length - 1].endDate,
      updatedBy: target.requesterUid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return periods;
  });
};

/** Las reuniones del planificador se guardan a medianoche UTC; las demas, con su hora real. */
const meetingDay = (value: unknown): string | undefined => {
  if (!(value instanceof Timestamp)) return undefined;
  const date = value.toDate();
  return date.getTime() % 86_400_000 === 0 ? date.toISOString().slice(0, 10) : eventDay(date);
};

/** Dias del periodo en los que la persona ya tiene asignaciones que alguien debe reasignar. */
const findAssignedDates = async ({ congregation, uid, period }: Target): Promise<string[]> => {
  const from = new Date(`${period.startDate}T00:00:00Z`);
  const until = new Date(`${period.endDate}T00:00:00Z`);
  until.setUTCDate(until.getUTCDate() + 2);
  const firstWeek = new Date(from);
  firstWeek.setUTCDate(firstWeek.getUTCDate() - 6);
  const [meetings, talks] = await Promise.all([
    congregation.collection('meetings').where('assignedUserIds', 'array-contains', uid)
      .where('meetingDate', '>=', Timestamp.fromDate(from)).where('meetingDate', '<', Timestamp.fromDate(until)).get(),
    congregation.collection('outgoingTalks').where('speakerUserId', '==', uid).where('status', '==', 'scheduled')
      .where('weekStartDate', '>=', firstWeek.toISOString().slice(0, 10)).where('weekStartDate', '<=', period.endDate).get(),
  ]);
  const dates = [
    ...meetings.docs.filter(doc => doc.get('status') !== 'cancelled').map(doc => meetingDay(doc.get('meetingDate'))),
    ...talks.docs.map(doc => doc.get('talkDate') as string | undefined),
  ].filter((date): date is string => Boolean(date && date >= period.startDate && date <= period.endDate));
  return [...new Set(dates)].sort();
};

export const saveUnavailablePeriod = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ periods: UnavailablePeriod[]; assignedDates: string[] }> => {
    const target = await resolveTarget(request);
    const today = eventDay(new Date());
    const limit = `${Number(today.slice(0, 4)) + MAX_YEARS_AHEAD}${today.slice(4)}`;
    if (target.period.endDate < today || target.period.endDate > limit) {
      throw new HttpsError('invalid-argument', 'La ausencia debe terminar entre hoy y dentro de dos años.');
    }
    const periods = await updatePeriods(target, today, current => {
      const next = addUnavailablePeriod(current, target.period);
      if (next.length > MAX_UNAVAILABLE_PERIODS) {
        throw new HttpsError('failed-precondition', 'La persona ya tiene el máximo de ausencias registradas.');
      }
      return next;
    });
    return { periods, assignedDates: await findAssignedDates(target) };
  }
);

export const deleteUnavailablePeriod = onCall(
  { region: 'us-central1' },
  async (request): Promise<{ periods: UnavailablePeriod[] }> => {
    const target = await resolveTarget(request);
    const { startDate, endDate } = target.period;
    return {
      periods: await updatePeriods(target, eventDay(new Date()), current =>
        current.filter(period => period.startDate !== startDate || period.endDate !== endDate)),
    };
  }
);
