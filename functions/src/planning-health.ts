import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminDb } from './config/firebaseAdmin.js';
import {
  getRequesterProfile,
  getWeekStartKeyFromTimestamp,
  isAssignmentsManager,
  isMeetingsManager,
} from './meetings-management.js';
import { assertCongregationAccess } from './users/authorization.js';
import { resolveMeetingDate } from './modules/meetings/meeting-sections.js';
import {
  summarizePlanningHealth,
  type PlanningHealthMeeting,
  type PlanningHealthOutgoingTalk,
  type PlanningHealthSummary,
} from './modules/meetings/planning-health.js';

export const PLANNING_HEALTH_WINDOW_DAYS = 28;
const MAX_MEETINGS = 40;
const MAX_OUTGOING_TALKS = 100;
const MAX_HOSPITALITY_DRAFTS = 50;

const toDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export type PlanningHealthResult = PlanningHealthSummary & {
  windowDays: number;
  startDate: string;
  endDate: string;
};

/** Indicadores del panel: borradores pendientes, huecos vacíos y conflictos de las próximas 4 semanas. */
export const getPlanningHealthByManager = onCall(
  { region: 'us-central1' },
  async (request): Promise<PlanningHealthResult> => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');

    const congregationId = typeof request.data?.congregationId === 'string'
      ? request.data.congregationId.trim()
      : '';
    if (!congregationId) throw new HttpsError('invalid-argument', 'congregationId es obligatorio.');

    const requester = await getRequesterProfile(uid);
    if (!requester.isActive || requester.congregationId !== congregationId) {
      throw new HttpsError('permission-denied', 'No puedes consultar otra congregacion.');
    }
    if (!isMeetingsManager(requester) && !isAssignmentsManager(requester)) {
      throw new HttpsError('permission-denied', 'No tienes permisos para ver la planificacion.');
    }
    await assertCongregationAccess(congregationId);

    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + PLANNING_HEALTH_WINDOW_DAYS);
    end.setHours(23, 59, 59, 999);
    const firstWeekStart = getWeekStartKeyFromTimestamp(Timestamp.fromDate(start));
    const lastWeekStart = getWeekStartKeyFromTimestamp(Timestamp.fromDate(end));

    const congregation = adminDb.collection('congregations').doc(congregationId);
    const [meetingsSnap, talksSnap, draftsSnap] = await Promise.all([
      congregation.collection('meetings')
        .where('meetingDate', '>=', Timestamp.fromDate(start))
        .where('meetingDate', '<=', Timestamp.fromDate(end))
        .limit(MAX_MEETINGS)
        .get(),
      congregation.collection('outgoingTalks')
        .where('status', '==', 'scheduled')
        .where('weekStartDate', '>=', firstWeekStart)
        .where('weekStartDate', '<=', lastWeekStart)
        .limit(MAX_OUTGOING_TALKS)
        .get(),
      congregation.collection('hospitalitySchedules')
        .where('congregationId', '==', congregationId)
        .where('status', '==', 'draft')
        .where('endDate', '>=', toDateKey(start))
        .limit(MAX_HOSPITALITY_DRAFTS)
        .get(),
    ]);

    const meetings: PlanningHealthMeeting[] = meetingsSnap.docs.flatMap((doc) => {
      const data = doc.data();
      const meetingDate = resolveMeetingDate(data);
      return meetingDate ? [{ ...data, weekStartDate: getWeekStartKeyFromTimestamp(meetingDate) }] : [];
    });
    const outgoingTalks: PlanningHealthOutgoingTalk[] = talksSnap.docs.flatMap((doc) => {
      const { speakerUserId, weekStartDate } = doc.data();
      return typeof speakerUserId === 'string' && typeof weekStartDate === 'string'
        ? [{ speakerUserId, weekStartDate }]
        : [];
    });

    return {
      ...summarizePlanningHealth({ meetings, outgoingTalks, hospitalityDrafts: draftsSnap.size }),
      windowDays: PLANNING_HEALTH_WINDOW_DAYS,
      startDate: toDateKey(start),
      endDate: toDateKey(end),
    };
  }
);
