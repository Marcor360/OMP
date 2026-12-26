import { collection, doc } from 'firebase/firestore';

import { db } from '@/src/lib/firebase/app';

export const usersCollectionRef = () => collection(db, 'users');
export const userDocRef = (uid: string) => doc(db, 'users', uid);
export const tourProgressDocRef = (uid: string) => doc(db, 'users', uid, 'learning', 'tours');
export const eventsCollectionRef = () => collection(db, 'events');
export const eventDocRef = (eventId: string) => doc(db, 'events', eventId);
export const congregationDocRef = (congregationId: string) => doc(db, 'congregations', congregationId);

export const congregationPrivatePlanDocRef = (congregationId: string) =>
  doc(db, 'congregations', congregationId, 'private', 'plan');

export const congregationPrivateBillingDocRef = (congregationId: string) =>
  doc(db, 'congregations', congregationId, 'private', 'billing');
export const congregationMeetingsCollectionRef = (congregationId: string) =>
  collection(db, 'congregations', congregationId, 'meetings');

export const meetingDocRef = (congregationId: string, meetingId: string) =>
  doc(db, 'congregations', congregationId, 'meetings', meetingId);

export const meetingAssignmentsCollectionRef = (congregationId: string, meetingId: string) =>
  collection(db, 'congregations', congregationId, 'meetings', meetingId, 'assignments');

export const assignmentDocRef = (
  congregationId: string,
  meetingId: string,
  assignmentId: string
) => doc(db, 'congregations', congregationId, 'meetings', meetingId, 'assignments', assignmentId);

export const congregationNotificationsCollectionRef = (congregationId: string) =>
  collection(db, 'congregations', congregationId, 'notifications');

export const congregationNotificationDocRef = (
  congregationId: string,
  notificationId: string
) => doc(db, 'congregations', congregationId, 'notifications', notificationId);

export const outgoingTalksCollectionRef = (congregationId: string) =>
  collection(db, 'congregations', congregationId, 'outgoingTalks');

export const announcementsCollectionRef = (congregationId: string) =>
  collection(db, 'congregations', congregationId, 'announcements');

export const unavailabilityCollectionRef = (congregationId: string) =>
  collection(db, 'congregations', congregationId, 'unavailability');

export const unavailabilityDocRef = (congregationId: string, uid: string) =>
  doc(db, 'congregations', congregationId, 'unavailability', uid);

export const preachingReportSubmissionsCollectionRef = (
  congregationId: string,
  monthId: string
) =>
  collection(
    db,
    'congregations',
    congregationId,
    'preachingReports',
    monthId,
    'submissions'
  );

export const preachingReportSubmissionDocRef = (
  congregationId: string,
  monthId: string,
  userId: string
) =>
  doc(
    db,
    'congregations',
    congregationId,
    'preachingReports',
    monthId,
    'submissions',
    userId
  );

export const dashboardSummaryDocRef = (congregationId: string) =>
  doc(db, 'dashboardSummary', congregationId);

export const systemDocRef = (docId: string) => doc(db, 'system', docId);

// Módulo de limpieza
