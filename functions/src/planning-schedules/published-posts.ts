import { HttpsError } from 'firebase-functions/v2/https';

import { adminDb } from '../config/firebaseAdmin.js';
import type { NormalizedMeetingSection } from '../modules/meetings/meeting-sections.js';
import { isControlledReaderAssignment, isReaderRole, scheduledHospitalityItemsForMeeting } from '../planning-schedules.js';

const holdsPost = (sections: readonly NormalizedMeetingSection[], roleKey: string, uid: string): boolean =>
  sections.some((section) => section.assignments.some((assignment) =>
    (assignment.assignmentKey === `hospitalityMicrophones-${roleKey}`
      || (isReaderRole(roleKey) && isControlledReaderAssignment(section.sectionKey, { ...assignment })))
    && assignment.assignees.some((assignee) => assignee.assigneeUserId === uid)));

/**
 * Los puestos de una lista publicada solo cambian con "Sustituir". Se rechaza quitar a la persona
 * publicada; corregir un puesto que todavía no la mostraba sigue permitido.
 */
export async function assertPublishedPostsKept(params: {
  congregationId: string;
  meetingId: string;
  currentSections: readonly NormalizedMeetingSection[];
  sections: readonly NormalizedMeetingSection[];
}): Promise<void> {
  const items = await scheduledHospitalityItemsForMeeting(params.congregationId, params.meetingId).get();
  const replaced = items.docs.filter((item) => {
    const [roleKey, uid] = [item.get('roleKey') as string, item.get('userId') as string];
    return holdsPost(params.currentSections, roleKey, uid) && !holdsPost(params.sections, roleKey, uid);
  });
  if (!replaced.length) return;
  const schedules = await adminDb.getAll(...replaced.map((item) => item.ref.parent.parent!));
  if (schedules.some((schedule) => schedule.get('status') === 'published')) {
    throw new HttpsError(
      'failed-precondition',
      'Los puestos de una lista publicada solo se cambian con Sustituir, desde la lista.'
    );
  }
}
