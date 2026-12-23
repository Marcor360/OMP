import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { adminDb } from '../config/firebaseAdmin.js';
import {
  normalizeMeetingSectionsFromDoc, resolveMeetingDate, type NormalizedMeetingSection,
} from '../modules/meetings/meeting-sections.js';
import { resolveMeetingPart } from '../shared/meeting-parts.js';
import { reachesMonthlyLimit, readMonthlyLimits, type MonthlyLimits } from '../shared/monthly-limits.js';
import { formatDateKey } from './date-utils.js';

/** Debe ir antes de cualquier escritura de la transaccion. */
export async function enforceMonthlyTalkLimit(
  transaction: Transaction, congregation: DocumentReference,
  talk: { id: string; uid: string; date: string; limits: MonthlyLimits | undefined },
): Promise<void> {
  if (!reachesMonthlyLimit(talk.limits, 'outgoingTalks', Infinity)) return;
  const month = talk.date.slice(0, 7);
  const talks = await transaction.get(congregation.collection('outgoingTalks')
    .where('talkDate', '>=', `${month}-01`).where('talkDate', '<=', `${month}-31`));
  const count = talks.docs.filter((doc) => doc.id !== talk.id && doc.get('status') !== 'cancelled'
    && doc.get('speakerUserId') === talk.uid).length;
  if (reachesMonthlyLimit(talk.limits, 'outgoingTalks', count)) {
    throw new HttpsError('failed-precondition', `La persona ya alcanzó su máximo de salidas a discursar del mes (${month}).`);
  }
}

/** Partes de cada persona en una reunion. Canciones, oraciones y lectores no son partes autorizables. */
const countParts = (sections: NormalizedMeetingSection[]) => {
  const parts = new Map<string, { count: number; name?: string }>();
  for (const assignment of sections.filter(({ isEnabled }) => isEnabled).flatMap((section) => section.assignments)) {
    if (!resolveMeetingPart(assignment)) continue;
    for (const { assigneeUserId: uid, assigneeNameSnapshot: name } of assignment.assignees) {
      if (uid) parts.set(uid, { count: (parts.get(uid)?.count ?? 0) + 1, name });
    }
  }
  return parts;
};

/**
 * Solo revisa a quien recibe una parte mas: bajar el maximo despues no impide corregir la reunion.
 * Si la reunion cambia de mes, todas sus partes cuentan como nuevas en el mes de destino.
 */
export async function assertMeetingPartLimits(transaction: Transaction, params: {
  congregation: DocumentReference;
  meetingId: string;
  currentDate: Date | undefined;
  meetingDate: Date;
  currentSections: NormalizedMeetingSection[];
  sections: NormalizedMeetingSection[];
}): Promise<void> {
  const month = formatDateKey(params.meetingDate).slice(0, 7);
  const sameMonth = params.currentDate && formatDateKey(params.currentDate).startsWith(month);
  const current = countParts(sameMonth ? params.currentSections : []);
  const next = countParts(params.sections);
  const added = [...next.keys()].filter((uid) => next.get(uid)!.count > (current.get(uid)?.count ?? 0));
  if (!added.length) return;

  const profiles = await transaction.getAll(...added.map((uid) => adminDb.collection('users').doc(uid)));
  const limited = profiles.map((profile) => ({ uid: profile.id, limits: readMonthlyLimits(profile.get('monthlyLimits')) }))
    .filter(({ limits }) => reachesMonthlyLimit(limits, 'meetingParts', Infinity));
  if (!limited.length) return;

  const [year, monthNumber] = month.split('-').map(Number);
  // startDate puede ser el lunes de esa semana; el mes exacto se compara abajo con la fecha de la reunion.
  const meetings = await transaction.get(params.congregation.collection('meetings')
    .where('startDate', '>=', Timestamp.fromDate(new Date(year, monthNumber - 1, -6)))
    .where('startDate', '<', Timestamp.fromDate(new Date(year, monthNumber, 2))));
  const others = meetings.docs.filter((meeting) => {
    const date = resolveMeetingDate(meeting.data());
    return meeting.id !== params.meetingId && date && formatDateKey(date.toDate()).startsWith(month);
  }).map((meeting) => countParts(normalizeMeetingSectionsFromDoc(meeting.data())));

  for (const { uid, limits } of limited) {
    const { count, name } = next.get(uid)!;
    const total = others.reduce((sum, parts) => sum + (parts.get(uid)?.count ?? 0), count);
    if (reachesMonthlyLimit(limits, 'meetingParts', total - 1)) {
      throw new HttpsError('failed-precondition',
        `${name ?? 'La persona'} ya alcanzó su máximo de partes de la reunión del mes (${month}).`);
    }
  }
}
