import { FieldValue } from 'firebase-admin/firestore';

import { DEFAULT_PLANNING_TIME_ZONE, type PlanningMeetingType } from '../shared/planning-meetings.js';
import { zonedDateKey, zonedDayRange } from './date-utils.js';
import { buildProgramSections } from '../shared/meeting-program-templates.js';

export type HospitalityMeetingType = PlanningMeetingType;
type FirestoreRecord = Record<string, unknown>;

export const PLANNING_MEETING_TITLES: Record<HospitalityMeetingType, string> = {
  midweek: 'Reunion Vida y Ministerio Cristianos',
  weekend: 'Reunion del fin de semana',
};

export const planningMeetingDocId = (dateKey: string, meetingType: HospitalityMeetingType): string =>
  `planning-${dateKey}-${meetingType}`;

export const buildPlanningMeetingSkeleton = (params: {
  dateKey: string;
  meetingType: HospitalityMeetingType;
  requesterUid: string;
  timeZone?: string;
}): FirestoreRecord => {
  // Medianoche de la congregación, igual que las reuniones creadas desde la app.
  // Con la medianoche del servidor (UTC) en México se mostraban un día antes.
  // Al este de UTC se conserva la medianoche UTC: allí ya cae en el mismo día, y la
  // sincronización busca la reunión por su día UTC.
  const zoned = zonedDayRange(params.dateKey, params.timeZone ?? DEFAULT_PLANNING_TIME_ZONE);
  const utc = zonedDayRange(params.dateKey, 'UTC');
  const range = zoned.start.toMillis() >= utc.start.toMillis() ? zoned : utc;
  return {
    type: params.meetingType,
    meetingCategory: params.meetingType,
    title: PLANNING_MEETING_TITLES[params.meetingType],
    publicationStatus: 'awaiting_assignments',
    startDate: range.start,
    endDate: range.end,
    meetingDate: range.start,
    assignedUserIds: [],
    sections: buildProgramSections(params.meetingType),
    createdBy: params.requesterUid,
    updatedBy: params.requesterUid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
};

/**
 * Dia de una reunion existente. Los esqueletos de versiones anteriores se guardaron a
 * medianoche UTC: su dia es el del ID, no el que resulta al convertir la hora.
 */
export const existingMeetingDateKey = (docId: string, meetingDate: Date, timeZone: string): string => {
  const legacyDateKey = docId.match(/^planning-(\d{4}-\d{2}-\d{2})-/)?.[1];
  return legacyDateKey && meetingDate.toISOString() === `${legacyDateKey}T00:00:00.000Z`
    ? legacyDateKey
    : zonedDateKey(meetingDate, timeZone);
};
