/**
 * Fuente unica del estado de restriccion por cobro de una congregacion.
 * PURO: prohibido importar firebase, firebase-admin o react-native aqui.
 * Espejo de congregationBillingDataAdministrativeRestricted() en
 * rules_src/07-congregation-access.rules: cualquier cambio va en ambos.
 */

export type BillingRestriction =
  | { kind: 'none' }
  | { kind: 'grace'; graceUntilMs: number | null }
  | { kind: 'restricted' };

const RESTRICTED_STATUSES = new Set(['unpaid', 'canceled', 'incomplete_expired']);
const GRACE_STATUSES = new Set(['past_due', 'payment_action_required', 'incomplete']);

type RecordLike = Record<string, unknown>;

const asRecord = (value: unknown): RecordLike | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as RecordLike)
    : null;

/** Acepta Timestamp de firebase (cliente o admin): cualquier objeto con toMillis(). */
export const billingTimestampToMillis = (value: unknown): number | null => {
  const candidate = asRecord(value);
  if (!candidate || typeof candidate.toMillis !== 'function') return null;
  const millis = (candidate.toMillis as () => unknown)();
  return typeof millis === 'number' && Number.isFinite(millis) ? millis : null;
};

export const isBillingExemptionActive = (
  congregationData: RecordLike,
  nowMs: number = Date.now()
): boolean => {
  const exemption = asRecord(congregationData.billingExemption);
  if (!exemption || exemption.exempt !== true) return false;

  const expiresAt = billingTimestampToMillis(exemption.expiresAt);
  return expiresAt === null || expiresAt > nowMs;
};

export const resolveBillingRestriction = (
  congregationData: RecordLike,
  nowMs: number = Date.now()
): BillingRestriction => {
  if (isBillingExemptionActive(congregationData, nowMs)) return { kind: 'none' };

  const billing = asRecord(congregationData.billing);
  if (!billing || billing.provider !== 'stripe') return { kind: 'none' };

  const status = typeof billing.status === 'string' ? billing.status : '';
  if (billing.adminRestricted === true || RESTRICTED_STATUSES.has(status)) {
    return { kind: 'restricted' };
  }

  if (!GRACE_STATUSES.has(status)) return { kind: 'none' };

  const graceUntilMs = billingTimestampToMillis(billing.graceUntil);
  if (graceUntilMs !== null && graceUntilMs <= nowMs) return { kind: 'restricted' };

  return { kind: 'grace', graceUntilMs };
};
