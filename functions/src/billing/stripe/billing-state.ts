import {
  FieldValue,
  Timestamp,
  getFirestore,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { HttpsError } from 'firebase-functions/v2/https';

import {
  BILLING_CYCLE,
  BILLING_DAY,
  GRACE_DAYS,
  PLAN_LIMITS,
  isBillingPlanKey,
  priceToPlanKey,
  type BillingPlanKey,
} from './stripe-client.js';

export type BillingState = {
  enabled?: boolean;
  provider?: string;
  status?: string;
  billingDay?: number;
  billingCycle?: string;
  planKey?: BillingPlanKey;
  activeUsersLimit?: number;
  userLimit?: number;
  currentPeriodStart?: Timestamp | null;
  currentPeriodEnd?: Timestamp | null;
  nextPaymentDate?: Timestamp | null;
  graceDays?: number;
  graceStartedAt?: Timestamp | null;
  graceUntil?: Timestamp | null;
  adminRestricted?: boolean;
};

// SEC-01: identificadores internos de Stripe. Viven en
// congregations/{id}/private/billing, no en el documento raiz -- ver
// rules_src/21-congregations-people-meetings.rules.
export type PrivateBillingState = {
  stripePriceId?: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  lastPaymentStatus?: string;
  lastInvoiceId?: string;
  lastInvoiceUrl?: string | null;
  lastStripeEventId?: string;
  lastStripeEventAt?: Timestamp;
  lastSubscriptionEventAt?: Timestamp;
  lastInvoiceEventAt?: Timestamp | null;
};

export type CheckoutPayload = {
  congregationId?: string;
  planKey?: BillingPlanKey;
};

export type PortalPayload = {
  congregationId?: string;
};

export type StripeWebhookEvent = {
  id: string;
  type: string;
  created: number;
  data: {
    object: object;
  };
};

const GRACE_BILLING_STATUSES = new Set([
  'past_due',
  'payment_action_required',
  'incomplete',
]);

const RESTRICTED_BILLING_STATUSES = new Set([
  'unpaid',
  'canceled',
  'incomplete_expired',
]);

// Una suscripcion terminada no revive: volver a pagar crea otra distinta.
const ENDED_BILLING_STATUSES = new Set(['canceled', 'incomplete_expired']);

const OPEN_BILLING_STATUSES = new Set(['active', 'trialing', 'checkout_pending']);
const BILLING_SCAN_PAGE_SIZE = 200;

export const asTrimmedString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const timestampFromSeconds = (seconds: unknown): Timestamp | null => {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return null;
  return Timestamp.fromMillis(seconds * 1000);
};

export const timestampFromMillis = (millis: number): Timestamp =>
  Timestamp.fromMillis(Math.max(0, Math.floor(millis)));

export const toMillis = (value: unknown): number | null => {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const maybeTimestamp = value as { toMillis?: unknown };
    if (typeof maybeTimestamp.toMillis === 'function') {
      const millis = maybeTimestamp.toMillis() as number;
      return Number.isFinite(millis) ? millis : null;
    }
  }
  return null;
};

const addDays = (timestamp: Timestamp, days: number): Timestamp =>
  Timestamp.fromMillis(timestamp.toMillis() + days * 86400000);

export const getEventTimestamp = (event?: Pick<StripeWebhookEvent, 'created'>): Timestamp =>
  timestampFromSeconds(event?.created) ?? Timestamp.now();

const isTimestampInFuture = (value: unknown): boolean => {
  const millis = toMillis(value);
  return millis === null || millis > Date.now();
};

export const parseCheckoutPayload = (value: unknown): Required<CheckoutPayload> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'Solicitud de pago invalida.');
  }

  const source = value as Record<string, unknown>;
  const congregationId = asTrimmedString(source.congregationId);
  const planKey = source.planKey;

  if (!congregationId || !isBillingPlanKey(planKey)) {
    throw new HttpsError('invalid-argument', 'Se requiere congregacion y plan valido.');
  }

  return {
    congregationId,
    planKey,
  };
};

export const parsePortalPayload = (value: unknown): Required<PortalPayload> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'Solicitud de portal invalida.');
  }

  const source = value as Record<string, unknown>;
  const congregationId = asTrimmedString(source.congregationId);
  if (!congregationId) {
    throw new HttpsError('invalid-argument', 'Se requiere congregationId.');
  }

  return {
    congregationId,
  };
};

export const getCongregationRef = (congregationId: string) =>
  getFirestore().collection('congregations').doc(congregationId);

export const getCongregationPrivateBillingRef = (congregationId: string) =>
  getCongregationRef(congregationId).collection('private').doc('billing');

export const readPrivateBilling = async (
  congregationId: string
): Promise<PrivateBillingState | undefined> => {
  const snap = await getCongregationPrivateBillingRef(congregationId).get();
  return snap.exists ? (snap.data() as PrivateBillingState) : undefined;
};

export const readCongregation = async (congregationId: string) => {
  const ref = getCongregationRef(congregationId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Congregacion no encontrada.');
  }
  return { ref, data: snap.data() as Record<string, unknown> };
};

export const isBillingExempt = (data: Record<string, unknown>): boolean => {
  const exemption = data.billingExemption;
  return Boolean(
    typeof exemption === 'object' &&
      exemption !== null &&
      (exemption as Record<string, unknown>).exempt === true &&
      isTimestampInFuture((exemption as Record<string, unknown>).expiresAt)
  );
};

export const getBillingAccessUpdate = (
  status: string | null | undefined,
  existingBilling?: BillingState,
  eventTimestamp = Timestamp.now()
): Record<string, unknown> => {
  const normalizedStatus = status ?? 'unknown';

  if (OPEN_BILLING_STATUSES.has(normalizedStatus)) {
    return {
      'billing.graceDays': GRACE_DAYS,
      'billing.graceStartedAt': null,
      'billing.graceUntil': null,
      'billing.adminRestricted': false,
    };
  }

  if (GRACE_BILLING_STATUSES.has(normalizedStatus)) {
    // Un solo plazo por adeudo: solo un estado al corriente limpia graceUntil.
    const graceUntil = existingBilling?.graceUntil ?? addDays(eventTimestamp, GRACE_DAYS);

    return {
      'billing.graceDays': GRACE_DAYS,
      'billing.graceStartedAt': existingBilling?.graceStartedAt ?? eventTimestamp,
      'billing.graceUntil': graceUntil,
      // Un estado con gracia no levanta una restriccion vigente; solo un pago.
      'billing.adminRestricted':
        existingBilling?.adminRestricted === true || graceUntil.toMillis() <= Date.now(),
    };
  }

  if (RESTRICTED_BILLING_STATUSES.has(normalizedStatus)) {
    return {
      'billing.graceDays': GRACE_DAYS,
      'billing.adminRestricted': true,
    };
  }

  return {
    'billing.graceDays': GRACE_DAYS,
  };
};

type BillingEventSource = 'subscription' | 'invoice';
type BillingEvent = Pick<StripeWebhookEvent, 'id' | 'created'>;

const EVENT_CLOCK = {
  subscription: 'lastSubscriptionEventAt',
  invoice: 'lastInvoiceEventAt',
} as const;

/**
 * Stripe no garantiza el orden de entrega y los reintentos llegan tarde.
 * - `apply`: es lo mas reciente; cambia el acceso y sus datos.
 * - `details`: otro tipo de evento mas nuevo ya fijo el acceso, pero este trae
 *   los datos mas recientes de su tipo (periodo y plan, o ultima factura).
 * - `ignore`: atrasado, o de una suscripcion que ya no es la vigente.
 */
export const resolveBillingEventEffect = (params: {
  billing: BillingState | undefined;
  privateBilling: PrivateBillingState | undefined;
  source: BillingEventSource;
  subscriptionId: string | null;
  status: string;
  event?: BillingEvent;
}): 'apply' | 'details' | 'ignore' => {
  const { billing, privateBilling, source, subscriptionId, status, event } = params;
  const currentSubscriptionId = privateBilling?.stripeSubscriptionId;
  if (!currentSubscriptionId) return 'apply';

  const isOlderThan = (clock: Timestamp | null | undefined): boolean => {
    const clockMillis = toMillis(clock);
    return !!event && clockMillis !== null && getEventTimestamp(event).toMillis() < clockMillis;
  };
  const currentStatus = billing?.status ?? '';
  const currentEnded = ENDED_BILLING_STATUSES.has(currentStatus);

  if (currentSubscriptionId !== subscriptionId) {
    // Tras una cancelacion, la suscripcion nueva manda aunque su evento sea anterior.
    if (currentEnded) return 'apply';
    return OPEN_BILLING_STATUSES.has(status) && !isOlderThan(privateBilling.lastStripeEventAt)
      ? 'apply'
      : 'ignore';
  }

  if (isOlderThan(privateBilling[EVENT_CLOCK[source]])) return 'ignore';
  if (ENDED_BILLING_STATUSES.has(status)) return 'apply';
  if (currentEnded) return 'ignore';
  // 'incomplete' solo es el estado inicial de una suscripcion.
  if (status === 'incomplete' && ['active', 'trialing', 'past_due', 'unpaid'].includes(currentStatus)) {
    return 'ignore';
  }
  return isOlderThan(privateBilling.lastStripeEventAt) ? 'details' : 'apply';
};

/** Fechas del ultimo evento aplicado. Nunca retroceden, salvo al cambiar de suscripcion. */
export const getEventClockUpdate = (
  source: BillingEventSource,
  privateBilling: PrivateBillingState | undefined,
  subscriptionId: string | null,
  event?: BillingEvent
): Record<string, unknown> => {
  if (!event) return {};
  const eventAt = getEventTimestamp(event);
  const replaced = !!privateBilling?.stripeSubscriptionId && privateBilling.stripeSubscriptionId !== subscriptionId;
  if (replaced) {
    return { lastInvoiceEventAt: null, [EVENT_CLOCK[source]]: eventAt, lastStripeEventAt: eventAt };
  }
  const statusClock = privateBilling?.lastStripeEventAt;
  const statusClockMillis = toMillis(statusClock);
  return {
    [EVENT_CLOCK[source]]: eventAt,
    lastStripeEventAt:
      statusClockMillis !== null && statusClockMillis > eventAt.toMillis() ? statusClock : eventAt,
  };
};

export const resolveSubscriptionId = (value: unknown): string | null => {
  if (typeof value === 'string') return asTrimmedString(value);
  if (typeof value === 'object' && value !== null && 'id' in value) {
    return asTrimmedString((value as { id?: unknown }).id);
  }
  return null;
};

export const getInvoiceSubscriptionId = (invoice: Record<string, unknown>): string | null => {
  const parent = invoice.parent as {
    subscription_details?: { subscription?: unknown } | null;
  } | null | undefined;
  return resolveSubscriptionId(invoice.subscription) ??
    resolveSubscriptionId(parent?.subscription_details?.subscription);
};

export const resolveCustomerId = (value: unknown): string | null => {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'id' in value) {
    return asTrimmedString((value as { id?: unknown }).id);
  }
  return null;
};

export const listActiveUserDocsForCongregation = async (
  congregationId: string
): Promise<QueryDocumentSnapshot[]> => {
  const docs: QueryDocumentSnapshot[] = [];
  let lastDoc: QueryDocumentSnapshot | undefined;

  while (true) {
    let query = getFirestore()
      .collection('users')
      .where('congregationId', '==', congregationId)
      .where('isActive', '==', true)
      .orderBy('__name__')
      .limit(BILLING_SCAN_PAGE_SIZE);

    if (lastDoc) {
      query = query.startAfter(lastDoc);
    }

    const snap = await query.get();
    docs.push(...snap.docs);

    if (snap.size < BILLING_SCAN_PAGE_SIZE) {
      break;
    }

    lastDoc = snap.docs[snap.docs.length - 1];
  }

  return docs;
};

export const listBillingEnabledCongregationDocs = async (): Promise<QueryDocumentSnapshot[]> => {
  const docs: QueryDocumentSnapshot[] = [];
  let lastDoc: QueryDocumentSnapshot | undefined;

  while (true) {
    let query = getFirestore()
      .collection('congregations')
      .where('billing.enabled', '==', true)
      .orderBy('__name__')
      .limit(BILLING_SCAN_PAGE_SIZE);

    if (lastDoc) {
      query = query.startAfter(lastDoc);
    }

    const snap = await query.get();
    docs.push(...snap.docs);

    if (snap.size < BILLING_SCAN_PAGE_SIZE) {
      break;
    }

    lastDoc = snap.docs[snap.docs.length - 1];
  }

  return docs;
};

export const getObjectMetadata = (value: unknown): Record<string, string> => {
  if (typeof value !== 'object' || value === null) return {};
  const metadata = (value as Record<string, unknown>).metadata;
  if (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata)) return {};
  return Object.entries(metadata as Record<string, unknown>).reduce<Record<string, string>>(
    (acc, [key, item]) => {
      if (typeof item === 'string') acc[key] = item;
      return acc;
    },
    {}
  );
};

export const getSubscriptionItems = (
  subscription: Record<string, unknown>
): Record<string, unknown>[] => {
  const items = subscription.items;
  if (typeof items !== 'object' || items === null || !('data' in items)) return [];
  const data = (items as { data?: unknown }).data;
  return Array.isArray(data)
    ? data.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    : [];
};

const getSubscriptionPeriod = (subscription: Record<string, unknown>) => {
  const firstItem = getSubscriptionItems(subscription)[0];
  return {
    start:
      timestampFromSeconds(subscription.current_period_start) ??
      timestampFromSeconds(firstItem?.current_period_start),
    end:
      timestampFromSeconds(subscription.current_period_end) ??
      timestampFromSeconds(firstItem?.current_period_end),
  };
};

const subscriptionToBillingUpdate = (
  subscription: Record<string, unknown>,
  fallback?: Partial<BillingState> & Partial<PrivateBillingState>,
  existingBilling?: BillingState,
  event?: BillingEvent,
  updatesAccess = true
): { publicUpdate: Record<string, unknown>; privateUpdate: Record<string, unknown> } => {
  const period = getSubscriptionPeriod(subscription);
  const price = getSubscriptionItems(subscription)[0]?.price;
  const priceId =
    typeof price === 'object' && price !== null
      ? asTrimmedString((price as Record<string, unknown>).id)
      : null;
  const metadataPlanKey = getObjectMetadata(subscription).planKey;
  const planKey =
    priceToPlanKey(priceId) ??
    (isBillingPlanKey(metadataPlanKey) ? metadataPlanKey : undefined) ??
    fallback?.planKey;
  const subscriptionId = asTrimmedString(subscription.id);
  const status = asTrimmedString(subscription.status) ?? 'unknown';
  const planLimit = planKey ? PLAN_LIMITS[planKey] : null;

  return {
    publicUpdate: {
      'billing.enabled': true,
      'billing.provider': 'stripe',
      'billing.billingDay': BILLING_DAY,
      'billing.billingCycle': BILLING_CYCLE,
      'billing.planKey': planKey ?? null,
      'billing.activeUsersLimit': planLimit,
      'billing.userLimit': planLimit,
      'billing.currentPeriodStart': period.start,
      'billing.currentPeriodEnd': period.end,
      'billing.nextPaymentDate': period.end,
      'billing.cancelAtPeriodEnd': subscription.cancel_at_period_end === true,
      'billing.updatedAt': FieldValue.serverTimestamp(),
      ...(updatesAccess
        ? { 'billing.status': status, ...getBillingAccessUpdate(status, existingBilling, getEventTimestamp(event)) }
        : {}),
    },
    privateUpdate: {
      stripePriceId: priceId,
      stripeCustomerId: resolveCustomerId(subscription.customer),
      stripeSubscriptionId: subscriptionId,
      lastStripeEventId: event?.id ?? fallback?.lastStripeEventId ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    },
  };
};

export const updateCongregationFromSubscription = async (
  subscription: Record<string, unknown>,
  fallback?: Partial<BillingState> & Partial<PrivateBillingState> & { congregationId?: string },
  event?: Pick<StripeWebhookEvent, 'id' | 'created'>
): Promise<string | null> => {
  const congregationId =
    asTrimmedString(getObjectMetadata(subscription).congregationId) ??
    asTrimmedString(fallback?.congregationId);
  if (!congregationId) {
    logger.warn('[billing] subscription without congregationId metadata', {
      subscriptionId: subscription.id,
    });
    return null;
  }

  const ref = getCongregationRef(congregationId);
  const privateRef = getCongregationPrivateBillingRef(congregationId);

  // Atomico: si el estado publico cambia, el privado cambia con el (o ninguno).
  // Si la congregacion ya se borro, escribir con merge la recrearia vacia.
  return getFirestore().runTransaction(async (transaction) => {
    const [snap, privateSnap] = await Promise.all([transaction.get(ref), transaction.get(privateRef)]);
    if (!snap.exists) {
      logger.info('[billing] subscription event for deleted congregation ignored', {
        congregationId,
        subscriptionId: subscription.id,
      });
      return null;
    }

    const billing = (snap.data() as Record<string, unknown>).billing as BillingState | undefined;
    const privateBilling = privateSnap.data() as PrivateBillingState | undefined;
    const subscriptionId = asTrimmedString(subscription.id);
    const effect = resolveBillingEventEffect({
      billing,
      privateBilling,
      source: 'subscription',
      subscriptionId,
      status: asTrimmedString(subscription.status) ?? 'unknown',
      event,
    });
    if (effect === 'ignore') {
      logger.info('[billing] stale subscription event ignored', { congregationId, eventId: event?.id });
      return congregationId;
    }

    const { publicUpdate, privateUpdate } = subscriptionToBillingUpdate(
      subscription,
      fallback,
      billing,
      event,
      effect === 'apply'
    );
    // Las claves 'billing.*' solo son rutas anidadas en update(); set() las guardaria literales.
    transaction.update(ref, publicUpdate);
    transaction.set(
      privateRef,
      { ...privateUpdate, ...getEventClockUpdate('subscription', privateBilling, subscriptionId, event) },
      { merge: true }
    );
    return congregationId;
  });
};

// Requiere el indice de collectionGroup 'private' sobre 'stripeSubscriptionId'
// declarado en firestore.indexes.json (SEC-01 movio el campo fuera del
// documento raiz, donde antes bastaba un indice simple de coleccion).
export const findCongregationBySubscription = async (
  subscriptionId: string
): Promise<string | null> => {
  const snap = await getFirestore()
    .collectionGroup('private')
    .where('stripeSubscriptionId', '==', subscriptionId)
    .limit(1)
    .get();
  return snap.docs[0]?.ref.parent.parent?.id ?? null;
};

export const getInvoiceUrl = (invoice: Record<string, unknown>): string | null =>
  asTrimmedString(invoice.hosted_invoice_url) ?? asTrimmedString(invoice.invoice_pdf);
