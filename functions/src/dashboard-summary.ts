import {
  type DocumentReference,
  type DocumentData,
  FieldPath,
  FieldValue,
  Timestamp,
  getFirestore,
} from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { logger } from "firebase-functions/v2";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getVisibleListedUsers, isActiveUserListRecord, sanitizeUserForList } from "./users/list-sanitizers.js";
import { listCongregationUserDocs } from "./users/assignment-uniqueness.js";
import { zonedDateKey, zonedDayRange } from "./planning-schedules/date-utils.js";
import { isCongregationAccessBlocked } from "./shared/congregation-access.js";
import { countAssignedProgramParts, countAssignments, type DashboardAssignment } from "./shared/dashboard-counts.js";
import { logOperationalMetric } from "./shared/observability.js";
import { addDaysToDateKey } from "./shared/planning-meetings.js";
import { assertCongregationAccess } from "./users/authorization.js";

const REGION = "us-central1";
const TIME_ZONE = "America/Mexico_City";
const FULL_REFRESH_HOUR = "06";
const CONGREGATIONS_PER_PAGE = 100;
const CONCURRENT_REFRESHES = 5;
const MAX_MEETING_PREVIEWS = 3;
const MAX_MEETINGS_PER_MONTH = 60;
const MAX_ASSIGNMENTS_PER_MONTH = 500;

const summaryRef = (congregationId: string): DocumentReference<DocumentData> =>
  getFirestore().collection("dashboardSummary").doc(congregationId);

const asNonEmptyString = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const monthRange = (today: string): { start: Timestamp; end: Timestamp } => {
  const firstDay = `${today.slice(0, 7)}-01`;
  // El día 1 más 31 días siempre cae en el mes siguiente.
  const nextMonth = `${addDaysToDateKey(firstDay, 31).slice(0, 7)}-01`;
  return {
    start: zonedDayRange(firstDay, TIME_ZONE).start,
    end: zonedDayRange(addDaysToDateKey(nextMonth, -1), TIME_ZONE).end,
  };
};

type PlainTimestamp = { seconds: number; nanoseconds: number };
const toPlainTimestamp = ({ seconds, nanoseconds }: Timestamp): PlainTimestamp => ({ seconds, nanoseconds });
const toDueDate = ({ seconds }: Timestamp | PlainTimestamp): Date => new Date(seconds * 1000);

/**
 * Toda la congregación lee este documento: solo lleva reuniones publicadas y
 * conteos, nunca borradores ni nombres de personas.
 */
const buildDashboardSummary = async (congregationId: string, now: Date): Promise<DocumentData> => {
  const db = getFirestore();
  const today = zonedDateKey(now, TIME_ZONE);
  const month = monthRange(today);
  const published = db
    .collection("congregations")
    .doc(congregationId)
    .collection("meetings")
    .where("publicationStatus", "==", "published");

  const [userDocs, monthMeetings, upcomingMeetings, monthAssignments] = await Promise.all([
    listCongregationUserDocs({ congregationId }),
    published
      .where("meetingDate", ">=", month.start)
      .where("meetingDate", "<=", month.end)
      .orderBy("meetingDate", "asc")
      .limit(MAX_MEETINGS_PER_MONTH)
      .get(),
    published
      .where("meetingDate", ">=", zonedDayRange(today, TIME_ZONE).start)
      .orderBy("meetingDate", "asc")
      .limit(MAX_MEETING_PREVIEWS)
      .get(),
    // Las creadas a mano antes guardaron la fecha como objeto, y Firestore solo compara valores del mismo tipo.
    Promise.all([
      [month.start, month.end],
      [toPlainTimestamp(month.start), { ...toPlainTimestamp(month.end), nanoseconds: 0 }],
    ].map(([start, end]) => db
      .collectionGroup("assignments")
      .where("congregationId", "==", congregationId)
      .where("dueDate", ">=", start)
      .where("dueDate", "<=", end)
      .limit(MAX_ASSIGNMENTS_PER_MONTH)
      .get())),
  ]);

  const visibleUsers = getVisibleListedUsers(
    userDocs.map((docSnap) => sanitizeUserForList(docSnap.id, docSnap.data()))
  );
  const programParts = monthMeetings.docs.flatMap((docSnap): DashboardAssignment[] => {
    const meeting = docSnap.data();
    const dateKey = zonedDateKey((meeting.meetingDate as Timestamp).toDate(), TIME_ZONE);
    return Array.from({ length: countAssignedProgramParts(meeting) }, () => ({
      dateKey, inMeeting: true, isProgramPart: true,
    }));
  });
  const assignments = monthAssignments.flatMap(({ docs }) => docs).map((docSnap): DashboardAssignment => {
    const { dueDate, status } = docSnap.data();
    return {
      dateKey: zonedDateKey(toDueDate(dueDate as Timestamp | PlainTimestamp), TIME_ZONE),
      status,
      inMeeting: docSnap.ref.parent.parent?.parent.id === "meetings",
      isProgramPart: false,
    };
  });

  return {
    congregationId,
    metrics: {
      totalUsers: visibleUsers.length,
      activeUsers: visibleUsers.filter(isActiveUserListRecord).length,
      totalMeetings: monthMeetings.size,
      scheduledMeetings: monthMeetings.size,
      ...countAssignments([...programParts, ...assignments], today),
    },
    upcomingMeetings: upcomingMeetings.docs.map((docSnap) => {
      const data = docSnap.data();
      const startDate = data.startDate ?? data.meetingDate;
      return {
        id: docSnap.id,
        title: asNonEmptyString(data.title) ?? "Reunion",
        publicationStatus: "published",
        type: asNonEmptyString(data.type) ?? "weekend",
        meetingCategory: asNonEmptyString(data.meetingCategory) ?? null,
        startDate,
        endDate: data.endDate ?? startDate,
        location: asNonEmptyString(data.location) ?? null,
      };
    }),
    // Lo escribían versiones anteriores, con nombres de personas.
    pendingAssignments: FieldValue.delete(),
    generatedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
};

const setStale = async (ref: DocumentReference<DocumentData>, stale: boolean): Promise<void> => {
  const current = await ref.get();
  if (current.exists && (current.get("stale") === true) !== stale) await ref.update({ stale });
};

const refreshDashboardSummary = async (congregationId: string, now = new Date()): Promise<void> => {
  const ref = summaryRef(congregationId);
  // Se limpia antes de leer: un cambio que llegue durante el cálculo vuelve a marcarlo.
  await setStale(ref, false);
  try {
    await ref.set(await buildDashboardSummary(congregationId, now), { merge: true });
  } catch (error) {
    await setStale(ref, true);
    throw error;
  }
};

const markStaleOn = (document: string) => onDocumentWritten(
  { document, region: REGION, maxInstances: 5 },
  async (event) => {
    await setStale(summaryRef(event.params.congregationId), true);
  }
);

export const markDashboardStaleOnMeetingWrite =
  markStaleOn("congregations/{congregationId}/meetings/{meetingId}");

export const markDashboardStaleOnMeetingAssignmentWrite =
  markStaleOn("congregations/{congregationId}/meetings/{meetingId}/assignments/{assignmentId}");

export const markDashboardStaleOnAssignmentWrite =
  markStaleOn("congregations/{congregationId}/assignments/{assignmentId}");

const getRequesterCongregationId = async (uid: string): Promise<string> => {
  const snap = await getFirestore().collection("users").doc(uid).get();
  if (!snap.exists) {
    throw new HttpsError("permission-denied", "No se encontro el perfil del usuario.");
  }

  const data = snap.data() as Record<string, unknown>;
  const congregationId = asNonEmptyString(data.congregationId);
  const role = asNonEmptyString(data.role);

  if (data.isActive !== true || !congregationId || role !== "admin") {
    throw new HttpsError("permission-denied", "Solo un administrador activo puede refrescar el resumen.");
  }

  return congregationId;
};

export const refreshDashboardSummaryForCurrentCongregation = onCall(
  {
    region: REGION,
    timeoutSeconds: 120,
    memory: "256MiB",
    maxInstances: 3,
  },
  async (request): Promise<{ ok: true }> => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Debes iniciar sesion.");
    }

    const congregationId = await getRequesterCongregationId(request.auth.uid);
    await assertCongregationAccess(congregationId);
    await refreshDashboardSummary(congregationId);
    return { ok: true };
  }
);

const listActiveCongregationIds = async (): Promise<string[]> => {
  const page = getFirestore()
    .collection("congregations")
    .where("isActive", "==", true)
    .orderBy(FieldPath.documentId())
    .limit(CONGREGATIONS_PER_PAGE);
  const ids: string[] = [];
  let snap = await page.get();
  while (!snap.empty) {
    ids.push(...snap.docs.filter((docSnap) => !isCongregationAccessBlocked(docSnap.data())).map(({ id }) => id));
    if (snap.size < CONGREGATIONS_PER_PAGE) break;
    snap = await page.startAfter(snap.docs[snap.size - 1]).get();
  }
  return ids;
};

const listStaleCongregationIds = async (): Promise<string[]> =>
  (await getFirestore().collection("dashboardSummary").where("stale", "==", true).get()).docs.map(({ id }) => id);

/** A las 6:00 recalcula todas, porque cambia el día; el resto de las horas, solo las que tuvieron cambios. */
export const refreshDashboardSummaries = async (now: Date): Promise<{ processed: number; failed: number }> => {
  const hour = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(now);
  const ids = await (hour === FULL_REFRESH_HOUR ? listActiveCongregationIds() : listStaleCongregationIds());
  let failed = 0;

  for (let index = 0; index < ids.length; index += CONCURRENT_REFRESHES) {
    await Promise.all(ids.slice(index, index + CONCURRENT_REFRESHES).map(async (congregationId) => {
      try {
        await refreshDashboardSummary(congregationId, now);
      } catch (error) {
        failed += 1;
        logger.error("Failed to refresh dashboard summary", { congregationId, error });
      }
    }));
  }
  return { processed: ids.length - failed, failed };
};

export const scheduledDashboardSummaryRefresh = onSchedule(
  {
    schedule: "0 6-22 * * *",
    timeZone: TIME_ZONE,
    region: REGION,
    timeoutSeconds: 540,
    memory: "512MiB",
    maxInstances: 1,
  },
  async (event) => {
    const startedAt = Date.now();
    const result = await refreshDashboardSummaries(new Date(event.scheduleTime));
    logOperationalMetric("dashboard.summary_refresh", { durationMs: Date.now() - startedAt, ...result });
  }
);
