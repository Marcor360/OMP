import { billingTimestampToMillis, resolveBillingRestriction } from '../../shared/billing-restriction.js';

/**
 * Decide que recordatorio de cobro corresponde hoy a una congregacion.
 * PURO: sin Firestore, para probar cada caso. El job diario envia como mucho
 * uno por congregacion y usa `key` para no repetirlo.
 */

export type BillingReminder = {
  key: string;
  kind: 'restricted' | 'grace_ending' | 'payment_upcoming' | 'payment_due';
  title: string;
  body: string;
  metadata: Record<string, unknown>;
};

const DAY_MS = 86_400_000;
const BILLING_TIME_ZONE = 'America/Mexico_City';
const PAYMENT_REMINDER_DAYS = new Set([5, 0]);

/** Dias de calendario entre hoy y la fecha, en la zona horaria del cobro. */
export const calendarDaysUntil = (targetMs: number, nowMs: number): number => {
  const dayKey = (ms: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: BILLING_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
    return Date.parse(`${parts}T00:00:00Z`);
  };
  return Math.round((dayKey(targetMs) - dayKey(nowMs)) / DAY_MS);
};

export const formatBillingDate = (ms: number): string =>
  new Intl.DateTimeFormat('es-MX', {
    timeZone: BILLING_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(ms));

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const planBillingReminder = (
  congregationId: string,
  congregationData: Record<string, unknown>,
  nowMs: number
): BillingReminder | null => {
  const restriction = resolveBillingRestriction(congregationData, nowMs);
  const billing = (congregationData.billing ?? {}) as Record<string, unknown>;

  if (restriction.kind === 'restricted') {
    // Una vez por episodio: el inicio de la gracia identifica el episodio.
    const episode = billingTimestampToMillis(billing.graceStartedAt)
      ?? billingTimestampToMillis(billing.graceUntil);
    return {
      key: `${congregationId}:restricted:${episode !== null ? isoDay(episode) : String(billing.status ?? 'unknown')}`,
      kind: 'restricted',
      title: 'Funciones administrativas de OMP restringidas',
      body: 'Por un pago pendiente, no se pueden crear ni editar datos administrativos. Los usuarios pueden seguir consultando su información. Regulariza el pago desde Pagos.',
      metadata: { billingReminder: true, billingRestricted: true },
    };
  }

  if (restriction.kind === 'grace') {
    if (restriction.graceUntilMs === null) return null;
    if (calendarDaysUntil(restriction.graceUntilMs, nowMs) !== 1) return null;
    return {
      key: `${congregationId}:grace:${isoDay(restriction.graceUntilMs)}:1`,
      kind: 'grace_ending',
      title: 'Mañana se restringe OMP',
      body: `El periodo de gracia termina el ${formatBillingDate(restriction.graceUntilMs)}. Si el pago no se regulariza, se restringirán las funciones administrativas.`,
      metadata: {
        billingReminder: true,
        graceUntil: new Date(restriction.graceUntilMs).toISOString(),
      },
    };
  }

  const nextPaymentMs = billingTimestampToMillis(billing.nextPaymentDate);
  if (nextPaymentMs === null) return null;

  const days = calendarDaysUntil(nextPaymentMs, nowMs);
  if (!PAYMENT_REMINDER_DAYS.has(days)) return null;

  const date = formatBillingDate(nextPaymentMs);
  return {
    key: `${congregationId}:${isoDay(nextPaymentMs)}:${days}`,
    kind: days === 0 ? 'payment_due' : 'payment_upcoming',
    title: days === 0 ? 'Pago de OMP vence hoy' : 'Pago próximo de OMP',
    body: days === 0
      ? `El pago mensual de OMP Suite de tu congregación vence hoy, ${date}.`
      : `El pago mensual de OMP Suite de tu congregación se realizará el ${date}.`,
    metadata: {
      billingReminder: true,
      daysUntilPayment: days,
      nextPaymentDate: new Date(nextPaymentMs).toISOString(),
    },
  };
};
