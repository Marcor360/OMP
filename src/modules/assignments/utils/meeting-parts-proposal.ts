import { resolveMeetingPart, type MeetingPart } from '@/functions/src/shared/meeting-parts';
import { reachesMonthlyLimit } from '@/functions/src/shared/monthly-limits';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import {
  createEmptyMeetingAssignee,
  type MeetingAssignmentAssignee,
  type MeetingProgramAssignment,
  type MeetingProgramSection,
} from '@/src/types/meeting/program';
import { parseDateKey } from '@/src/utils/dates/date-key';

import { isHospitalityMicrophonesControlledReader } from './meeting-readers';
import { canLeadMeetingPart } from './meeting-part-eligibility';
import { completePlanningMatch, type PlanningSlot } from './planning-match';

export type MeetingPartHistoryEntry = { uid: string; date: string; part?: MeetingPart };

/** noAuthorized: nadie activo tiene la marca. notAppointed: la tienen, pero no son ancianos ni siervos ministeriales. monthlyLimit: quienes estan libres alcanzaron su maximo de partes del mes. unavailable: quienes la tienen no estan libres. capacity: hay mas partes que personas. */
export type MeetingPartVacancyReason = 'noAuthorized' | 'notAppointed' | 'monthlyLimit' | 'unavailable' | 'capacity';
export type MeetingPartVacancy = { assignmentKey: string; title: string; reason: MeetingPartVacancyReason };

export type MeetingPartsProposal = {
  sections: MeetingProgramSection[];
  filled: number;
  vacancies: MeetingPartVacancy[];
};

type PartSlot = { assignment: MeetingProgramAssignment; part: MeetingPart };

// Texto que el guardado pone en lugar de un participante vacio.
const EMPTY_NAMES = new Set(['', 'sin asignar']);
const DAY_MS = 24 * 60 * 60 * 1000;

const isEmptyAssignee = (assignee: MeetingAssignmentAssignee): boolean =>
  !assignee.assigneeUserId && assignee.assigneeType !== 'specialExternalRole'
  && EMPTY_NAMES.has((assignee.assigneeNameSnapshot ?? '').trim().toLowerCase());

const partOf = (assignment: MeetingProgramAssignment): MeetingPart | undefined =>
  assignment.lockedFromMeetingEditor || isHospitalityMicrophonesControlledReader(assignment)
    ? undefined
    : resolveMeetingPart(assignment);

export const collectAssigneeIds = (sections: MeetingProgramSection[]): string[] =>
  sections.filter((section) => section.isEnabled).flatMap((section) =>
    section.assignments.flatMap((assignment) =>
      assignment.assignees.flatMap(({ assigneeUserId }) => assigneeUserId ? [assigneeUserId] : [])));

export const meetingPartHistory = (sections: MeetingProgramSection[], date: string): MeetingPartHistoryEntry[] =>
  sections.filter((section) => section.isEnabled).flatMap((section) =>
    section.assignments.flatMap((assignment) => {
      const part = partOf(assignment);
      return assignment.assignees.flatMap(({ assigneeUserId }) =>
        assigneeUserId ? [{ uid: assigneeUserId, date, part }] : []);
    }));

/** Dias entre la reunion y la participacion mas cercana, anterior o posterior. */
const buildRestDays = (meetingDate: string, history: MeetingPartHistoryEntry[]) => {
  const target = parseDateKey(meetingDate)?.getTime() ?? 0;
  const nearest = new Map<string, number>();
  const record = (key: string, days: number) => nearest.set(key, Math.min(nearest.get(key) ?? Infinity, days));
  for (const { uid, date, part } of history) {
    const days = Math.round(Math.abs((parseDateKey(date)?.getTime() ?? 0) - target) / DAY_MS);
    record(uid, days);
    if (part) record(`${part}/${uid}`, days);
  }
  return (uid: string, part?: MeetingPart) => nearest.get(part ? `${part}/${uid}` : uid) ?? Infinity;
};

const descending = (left: number, right: number): number => left === right ? 0 : right > left ? 1 : -1;

const withPerson = (assignment: MeetingProgramAssignment, user: ActiveCongregationUser): MeetingProgramAssignment => {
  const current = assignment.assignees.length ? assignment.assignees : [createEmptyMeetingAssignee()];
  return {
    ...assignment,
    // Una parte guardada vacia queda como informativa y no avisaria al asignado.
    assignmentScope: 'internal',
    assignees: current.map((assignee, index) => index === 0 ? {
      ...assignee,
      assigneeType: 'registeredUser',
      assigneeUserId: user.uid,
      assigneeNameSnapshot: user.displayName,
      publishNotificationSentAt: undefined,
      reminderSentAt: undefined,
    } : assignee),
  };
};

/**
 * Propone una persona autorizada para cada parte vacia, sin tocar lo ya elegido.
 * Nadie recibe dos partes en la misma reunion. Prefiere a quien lleva mas tiempo
 * sin esa parte y, en empate, sin participar. Es determinista y no guarda nada.
 */
export function proposeMeetingParts(params: {
  sections: MeetingProgramSection[];
  users: ActiveCongregationUser[];
  meetingDate: string;
  history: MeetingPartHistoryEntry[];
  /** Ocupados en esta reunion fuera de `sections`, con discurso fuera o ausentes. */
  unavailableUserIds: ReadonlySet<string>;
}): MeetingPartsProposal {
  const usersById = new Map(params.users.filter((user) => user.isActive).map((user) => [user.uid, user]));
  const marked = (part: MeetingPart) =>
    [...usersById.values()].filter((user) => user.meetingParts?.includes(part));
  const authorized = (part: MeetingPart) => marked(part).filter((user) => canLeadMeetingPart(user, part));
  // El discursante suele venir de otra congregacion: sin personas marcadas, su puesto no es un faltante.
  const isProposable = (part: MeetingPart) => part !== 'publicTalk' || marked(part).length > 0;

  const slots = params.sections.filter((section) => section.isEnabled).flatMap((section) =>
    section.assignments.flatMap((assignment): PartSlot[] => {
      const part = partOf(assignment);
      return part && isProposable(part) && assignment.assignees.every(isEmptyAssignee) ? [{ assignment, part }] : [];
    }));
  const taken = new Set([...params.unavailableUserIds, ...collectAssigneeIds(params.sections)]);
  const restDays = buildRestDays(params.meetingDate, params.history);

  const month = params.meetingDate.slice(0, 7);
  const partsThisMonth = new Map<string, number>();
  for (const { uid, date, part } of params.history) {
    if (part && date.startsWith(month)) partsThisMonth.set(uid, (partsThisMonth.get(uid) ?? 0) + 1);
  }
  const free = (part: MeetingPart) => authorized(part).filter((user) => !taken.has(user.uid));
  const planningSlots: PlanningSlot[] = slots.map(({ assignment, part }) => ({
    id: assignment.assignmentKey,
    meeting: params.meetingDate,
    month,
    candidates: free(part)
      .filter((user) => !reachesMonthlyLimit(user.monthlyLimits, 'meetingParts', partsThisMonth.get(user.uid) ?? 0))
      .map((user) => user.uid)
      .sort((left, right) => descending(restDays(left, part), restDays(right, part))
        || descending(restDays(left), restDays(right)) || left.localeCompare(right)),
  }));

  // Primero el reparto justo, empezando por la parte con menos opciones; el emparejamiento cubre los huecos.
  const preferred = new Map<string, string>();
  const chosen = new Set<string>();
  for (const slot of [...planningSlots].sort((left, right) => left.candidates.length - right.candidates.length)) {
    const uid = slot.candidates.find((candidate) => !chosen.has(candidate));
    if (!uid) continue;
    preferred.set(slot.id, uid);
    chosen.add(uid);
  }
  const capacities = [...usersById.keys()].map((uid) => ({ uid, monthly: { [month]: 1 }, total: 1 }));
  const matched = completePlanningMatch(planningSlots, capacities, preferred);

  return {
    sections: params.sections.map((section) => ({
      ...section,
      assignments: section.assignments.map((assignment) => {
        const user = usersById.get(matched.get(assignment.assignmentKey) ?? '');
        return user ? withPerson(assignment, user) : assignment;
      }),
    })),
    filled: matched.size,
    vacancies: slots.flatMap(({ assignment, part }, index): MeetingPartVacancy[] => matched.has(assignment.assignmentKey) ? [] : [{
      assignmentKey: assignment.assignmentKey,
      title: assignment.title,
      reason: !marked(part).length ? 'noAuthorized'
        : !authorized(part).length ? 'notAppointed'
        : !free(part).length ? 'unavailable'
        : !planningSlots[index].candidates.length ? 'monthlyLimit' : 'capacity',
    }]),
  };
}
