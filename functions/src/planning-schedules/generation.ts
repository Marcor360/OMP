import { FieldValue } from 'firebase-admin/firestore';

import { DEFAULT_PLANNING_TIME_ZONE, type PlanningMeetingType } from '../shared/planning-meetings.js';
import { zonedDayRange } from './date-utils.js';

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
  const range = zonedDayRange(params.dateKey, params.timeZone ?? DEFAULT_PLANNING_TIME_ZONE);
  return {
    type: params.meetingType,
    meetingCategory: params.meetingType,
    title: PLANNING_MEETING_TITLES[params.meetingType],
    publicationStatus: 'awaiting_assignments',
    startDate: range.start,
    endDate: range.end,
    meetingDate: range.start,
    assignedUserIds: [],
    sections: [],
    createdBy: params.requesterUid,
    updatedBy: params.requesterUid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
};
