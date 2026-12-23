import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { planningWeekStart, type PlanningMeetingType } from '../shared/planning-meetings.js';

type PlannedAssignment = { uid: string; date: string; name: string; meetingType: PlanningMeetingType };

/**
 * Quien sale a discursar no tiene asignaciones ese fin de semana. Las salidas leídas aquí y las listas
 * leídas en `hasPublishedWeekendAssignment` forman parte de cada transacción: dos cambios simultáneos
 * que se contradicen no pueden confirmarse ambos. Debe ir antes de cualquier escritura.
 */
export async function assertNoOutgoingTalkConflict(
  transaction: Transaction, congregation: DocumentReference, assignments: readonly PlannedAssignment[],
): Promise<void> {
  const weekend = assignments.filter(({ meetingType }) => meetingType === 'weekend');
  if (!weekend.length) return;
  const weeks = weekend.map(({ date }) => planningWeekStart(date)).sort();
  const talks = await transaction.get(congregation.collection('outgoingTalks')
    .where('status', '==', 'scheduled')
    .where('weekStartDate', '>=', weeks[0])
    .where('weekStartDate', '<=', weeks[weeks.length - 1]));
  const talkDates = new Map(talks.docs.map((talk) =>
    [`${talk.get('weekStartDate')}/${talk.get('speakerUserId')}`, talk.get('talkDate') as string]));
  for (const { uid, date, name } of weekend) {
    const talkDate = talkDates.get(`${planningWeekStart(date)}/${uid}`);
    if (talkDate) {
      throw new HttpsError(
        'failed-precondition',
        `${name} no puede tener asignaciones el fin de semana: sale a discursar esa semana (${talkDate}).`
      );
    }
  }
}

/** La lista publicada manda aunque su reunión todavía no esté sincronizada. */
export async function hasPublishedWeekendAssignment(
  transaction: Transaction, congregation: DocumentReference, uid: string, week: { start: string; end: string },
): Promise<boolean> {
  // Índice existente: (congregationId, status, endDate).
  const published = await transaction.get(congregation.collection('hospitalitySchedules')
    .where('congregationId', '==', congregation.id)
    .where('status', '==', 'published')
    .where('endDate', '>=', week.start));
  const lists = await Promise.all(published.docs
    .filter((schedule) => schedule.get('startDate') <= week.end)
    .map((schedule) => transaction.get(schedule.ref.collection('items').where('userId', '==', uid))));
  return lists.some((list) => list.docs.some((item) => item.get('status') === 'scheduled'
    && item.get('meetingType') === 'weekend'
    && item.get('meetingDate') >= week.start && item.get('meetingDate') <= week.end));
}
