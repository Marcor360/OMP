import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { adminDb } from './config/firebaseAdmin.js';

export const USAGE_COLLECTION = 'usageDaily';
export const USAGE_TIME_ZONE = 'America/Mexico_City';

const HOUR_MS = 60 * 60 * 1000;
const AUTH_PAGE_SIZE = 1000;
const PROFILE_BATCH_SIZE = 300;

export type UsageHour = { startMs: number; endMs: number; date: string; hour: string };

const localParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: USAGE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** Última hora completa antes de `now`, con su día y hora en México. */
export const previousHour = (now: Date): UsageHour => {
  const endMs = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  const startMs = endMs - HOUR_MS;
  const parts = Object.fromEntries(
    localParts.formatToParts(startMs).map(({ type, value }) => [type, value])
  );
  return { startMs, endMs, date: `${parts.year}-${parts.month}-${parts.day}`, hour: parts.hour };
};

export const wasActiveIn = (
  { startMs, endMs }: UsageHour,
  { lastRefreshTime, lastSignInTime }: { lastRefreshTime?: string | null; lastSignInTime?: string | null }
): boolean => {
  const lastActivity = Date.parse(lastRefreshTime || lastSignInTime || '');
  return lastActivity >= startMs && lastActivity < endMs;
};

const listActiveUids = async (usageHour: UsageHour): Promise<string[]> => {
  const uids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await getAuth().listUsers(AUTH_PAGE_SIZE, pageToken);
    uids.push(...page.users.filter(({ metadata }) => wasActiveIn(usageHour, metadata)).map(({ uid }) => uid));
    pageToken = page.pageToken;
  } while (pageToken);
  return uids;
};

const countByCongregation = async (uids: string[]): Promise<Record<string, number>> => {
  const counts: Record<string, number> = {};
  for (let index = 0; index < uids.length; index += PROFILE_BATCH_SIZE) {
    const refs = uids.slice(index, index + PROFILE_BATCH_SIZE).map((uid) => adminDb.collection('users').doc(uid));
    const profiles = await adminDb.getAll(...refs, { fieldMask: ['congregationId'] });
    for (const profile of profiles) {
      const congregationId: unknown = profile.get('congregationId');
      if (typeof congregationId !== 'string' || !congregationId) continue;
      counts[congregationId] = (counts[congregationId] ?? 0) + 1;
    }
  }
  return counts;
};

/**
 * Guarda cuántas personas usaron OMP en la última hora completa, por
 * congregación. Solo se almacenan totales: ningún documento identifica a nadie.
 * Una hora ya medida no se recalcula: Auth solo conserva la última renovación, así
 * que una ejecución repetida más tarde contaría de menos.
 */
export const recordUsageHour = async (now: Date): Promise<{ date: string; hour: string; activeUsers: number } | null> => {
  const usageHour = previousHour(now);
  const { date, hour } = usageHour;
  const day = adminDb.collection(USAGE_COLLECTION).doc(date);
  if ((await day.get()).data()?.hours?.[hour]) return null;

  const counts = await countByCongregation(await listActiveUids(usageHour));

  // Se escribe también en cero: distingue una hora sin uso de una sin medir.
  await day.set(
    { date, timeZone: USAGE_TIME_ZONE, hours: { [hour]: counts }, updatedAt: FieldValue.serverTimestamp() },
    { mergeFields: ['date', 'timeZone', `hours.${hour}`, 'updatedAt'] }
  );
  return { date, hour, activeUsers: Object.values(counts).reduce((total, count) => total + count, 0) };
};

export const recordHourlyUsage = onSchedule(
  {
    schedule: '0 * * * *',
    timeZone: USAGE_TIME_ZONE,
    region: 'us-central1',
    timeoutSeconds: 300,
    memory: '256MiB',
    maxInstances: 1,
    retryCount: 2,
  },
  async ({ scheduleTime }) => {
    const recorded = await recordUsageHour(new Date(scheduleTime));
    logger.info(recorded ? '[recordHourlyUsage] Hora registrada' : '[recordHourlyUsage] Hora ya medida', { ...recorded });
  }
);
