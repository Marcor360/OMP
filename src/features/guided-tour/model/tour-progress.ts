import type {
  Tour,
  TourInvitation,
  TourProgress,
  TourRecord,
  TourStatus,
  TourStep,
} from '@/src/features/guided-tour/model/tour.types';

export const INVITATION_REPEAT_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_INVITATIONS = 2;

const MAX_TOURS = 100;
const MAX_STEPS = 100;

export const emptyTourProgress = (): TourProgress => ({ invitation: null, known: null, tours: {} });

// --- Lectura del estado -----------------------------------------------------

const isStepPending = (record: TourRecord | undefined, tour: Tour, step: TourStep): boolean =>
  !record || record.version < tour.version || (record.seen[step.id] ?? 0) < (step.version ?? 1);

export const getPendingSteps = (progress: TourProgress, tour: Tour): TourStep[] =>
  tour.steps.filter((step) => isStepPending(progress.tours[tour.id], tour, step));

export function getTourStatus(progress: TourProgress, tour: Tour): TourStatus {
  const record = progress.tours[tour.id];
  if (record?.completedAt) return getPendingSteps(progress, tour).length ? 'updated' : 'completed';
  if (record?.skippedAt && record.skippedAt >= record.updatedAt) return 'skipped';
  if (record?.startedAt) return 'in_progress';
  return progress.known && !progress.known.includes(tour.id) ? 'new' : 'pending';
}

/** Tras una actualización se muestran solo los pasos que cambiaron. */
export const getStepsToRun = (progress: TourProgress, tour: Tour): readonly TourStep[] =>
  getTourStatus(progress, tour) === 'updated' ? getPendingSteps(progress, tour) : tour.steps;

export function getResumeStepId(progress: TourProgress, tour: Tour): string {
  const steps = getStepsToRun(progress, tour);
  const status = getTourStatus(progress, tour);
  if (status === 'in_progress' || status === 'skipped') {
    const pending = getPendingSteps(progress, tour);
    const lastStep = steps.find((step) => step.id === progress.tours[tour.id]?.lastStep);
    // Si llegó al final dejando pasos sin ver, continúa en el primero que falta.
    const reachedEnd = lastStep === steps[steps.length - 1] && !pending.includes(lastStep);
    if (lastStep && !reachedEnd) return lastStep.id;
    return (pending[0] ?? steps[0]).id;
  }
  return steps[0].id;
}

/** El avance general solo cuenta los recorridos disponibles para la persona. */
export function getOverallProgress(progress: TourProgress, tours: readonly Tour[]) {
  const completed = tours.filter((tour) => getTourStatus(progress, tour) === 'completed').length;
  return {
    completed,
    total: tours.length,
    percent: tours.length ? Math.round((completed / tours.length) * 100) : 0,
  };
}

export function shouldInvite(progress: TourProgress, now: number): boolean {
  if (Object.values(progress.tours).some((record) => record.startedAt)) return false;
  const { invitation } = progress;
  if (!invitation) return true;
  return invitation.answer === 'later'
    && invitation.count < MAX_INVITATIONS
    && now - invitation.at >= INVITATION_REPEAT_AFTER_MS;
}

// --- Cambios ----------------------------------------------------------------

const newRecord = (tour: Tour, now: number, run = 0): TourRecord => ({
  run,
  version: tour.version,
  seen: {},
  lastStep: null,
  startedAt: null,
  completedAt: null,
  skippedAt: null,
  updatedAt: now,
});

const withRecord = (
  progress: TourProgress,
  tour: Tour,
  available: readonly Tour[],
  record: TourRecord
): TourProgress => ({
  ...progress,
  known: [...new Set([...(progress.known ?? available.map(({ id }) => id)), tour.id])],
  tours: { ...progress.tours, [tour.id]: record },
});

export function answerInvitation(
  progress: TourProgress,
  answer: TourInvitation['answer'],
  available: readonly Tour[],
  now: number
): TourProgress {
  const previous = progress.invitation?.count ?? 0;
  return {
    ...progress,
    known: progress.known ?? available.map(({ id }) => id),
    invitation: { answer, at: now, count: answer === 'later' ? previous + 1 : previous },
  };
}

/** Registra el paso visitado. Repetir un recorrido completado no borra su estado. */
export function visitStep(
  progress: TourProgress,
  tour: Tour,
  stepId: string,
  available: readonly Tour[],
  now: number
): TourProgress {
  const record = progress.tours[tour.id] ?? newRecord(tour, now);
  return withRecord(progress, tour, available, {
    ...record,
    lastStep: stepId,
    startedAt: record.startedAt ?? now,
    updatedAt: Math.max(now, record.updatedAt + 1),
  });
}

/** Marca un paso como visto; al no quedar pendientes, el recorrido se completa. */
export function completeStep(
  progress: TourProgress,
  tour: Tour,
  stepId: string,
  available: readonly Tour[],
  now: number
): TourProgress {
  const visited = visitStep(progress, tour, stepId, available, now);
  const record = visited.tours[tour.id];
  const step = tour.steps.find(({ id }) => id === stepId);
  if (!step) return progress;

  const isOutdated = record.version < tour.version;
  const updated: TourRecord = {
    ...record,
    version: Math.max(record.version, tour.version),
    seen: { ...(isOutdated ? {} : record.seen), [stepId]: step.version ?? 1 },
  };
  const next = withRecord(visited, tour, available, updated);
  if (getPendingSteps(next, tour).length > 0) return next;
  return withRecord(next, tour, available, { ...updated, completedAt: now });
}

export function skipTour(
  progress: TourProgress,
  tour: Tour,
  available: readonly Tour[],
  now: number
): TourProgress {
  const record = progress.tours[tour.id] ?? newRecord(tour, now);
  const at = Math.max(now, record.updatedAt + 1);
  return withRecord(progress, tour, available, { ...record, skippedAt: at, updatedAt: at });
}

export function resetTours(
  progress: TourProgress,
  tours: readonly Tour[],
  now: number
): TourProgress {
  const reset = tours
    .filter((tour) => progress.tours[tour.id])
    .map((tour) => [tour.id, newRecord(tour, now, progress.tours[tour.id].run + 1)] as const);
  return { ...progress, tours: { ...progress.tours, ...Object.fromEntries(reset) } };
}

// --- Fusión entre dispositivos ----------------------------------------------

const latest = (left: number | null, right: number | null): number | null =>
  left === null ? right : right === null ? left : Math.max(left, right);

const earliest = (left: number | null, right: number | null): number | null =>
  left === null ? right : right === null ? left : Math.min(left, right);

function mergeRecords(left: TourRecord, right: TourRecord): TourRecord {
  if (left.run !== right.run) return left.run > right.run ? left : right;

  const seenSource = left.version === right.version
    ? [left, right]
    : [left.version > right.version ? left : right];
  const seen: Record<string, number> = {};
  seenSource.forEach((record) => Object.entries(record.seen).forEach(([id, version]) => {
    seen[id] = Math.max(seen[id] ?? 0, version);
  }));
  const isLeftNewer = left.updatedAt === right.updatedAt
    ? (left.lastStep ?? '') > (right.lastStep ?? '')
    : left.updatedAt > right.updatedAt;

  return {
    run: left.run,
    version: Math.max(left.version, right.version),
    seen,
    lastStep: (isLeftNewer ? left : right).lastStep,
    startedAt: earliest(left.startedAt, right.startedAt),
    completedAt: latest(left.completedAt, right.completedAt),
    skippedAt: latest(left.skippedAt, right.skippedAt),
    updatedAt: Math.max(left.updatedAt, right.updatedAt),
  };
}

const INVITATION_PRIORITY: Record<TourInvitation['answer'], number> = { later: 0, accepted: 1, never: 2 };

function mergeInvitations(
  left: TourInvitation | null,
  right: TourInvitation | null
): TourInvitation | null {
  if (!left || !right) return left ?? right;
  const isLeftStronger = INVITATION_PRIORITY[left.answer] >= INVITATION_PRIORITY[right.answer];
  return {
    answer: (isLeftStronger ? left : right).answer,
    at: Math.max(left.at, right.at),
    count: Math.max(left.count, right.count),
  };
}

/**
 * Une dos copias del avance sin perder pasos vistos. Es conmutativa e
 * idempotente: no importa qué dispositivo sincronice primero ni cuántas veces.
 */
export function mergeTourProgress(left: TourProgress, right: TourProgress): TourProgress {
  const tours: Record<string, TourRecord> = { ...left.tours };
  Object.entries(right.tours).forEach(([id, record]) => {
    tours[id] = tours[id] ? mergeRecords(tours[id], record) : record;
  });
  return {
    invitation: mergeInvitations(left.invitation, right.invitation),
    known: left.known && right.known
      ? [...new Set([...left.known, ...right.known])].sort()
      : left.known ?? right.known,
    tours,
  };
}

// --- Validación de datos guardados ------------------------------------------

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;

const toTime = (value: unknown): number | null => toCount(value) || null;

function parseRecord(value: unknown): TourRecord | null {
  if (!isObject(value)) return null;
  const seen = isObject(value.seen) ? value.seen : {};
  return {
    run: toCount(value.run),
    version: toCount(value.version),
    seen: Object.fromEntries(
      Object.entries(seen).slice(0, MAX_STEPS).map(([id, version]) => [id, toCount(version)])
    ),
    lastStep: typeof value.lastStep === 'string' ? value.lastStep : null,
    startedAt: toTime(value.startedAt),
    completedAt: toTime(value.completedAt),
    skippedAt: toTime(value.skippedAt),
    updatedAt: toCount(value.updatedAt),
  };
}

function parseInvitation(value: unknown): TourInvitation | null {
  if (!isObject(value)) return null;
  const { answer } = value;
  if (answer !== 'accepted' && answer !== 'later' && answer !== 'never') return null;
  return { answer, at: toCount(value.at), count: toCount(value.count) };
}

/**
 * Descarta datos dañados. Conserva recorridos que esta versión no conoce: los
 * pudo guardar una versión más reciente de OMP en otro dispositivo.
 */
export function parseTourProgress(value: unknown): TourProgress {
  if (!isObject(value)) return emptyTourProgress();
  const tours: Record<string, TourRecord> = {};
  Object.entries(isObject(value.tours) ? value.tours : {}).slice(0, MAX_TOURS).forEach(([id, raw]) => {
    const record = parseRecord(raw);
    if (record) tours[id] = record;
  });
  return {
    invitation: parseInvitation(value.invitation),
    known: Array.isArray(value.known)
      ? value.known.filter((id): id is string => typeof id === 'string').slice(0, MAX_TOURS)
      : null,
    tours,
  };
}
