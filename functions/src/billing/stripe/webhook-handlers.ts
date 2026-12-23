import { createHash } from 'node:crypto';

import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';

import {
  claimWebhookEvent,
  markWebhookEventProcessed,
  releaseWebhookEvent,
  WEBHOOK_EVENTS_COLLECTION,
  type WebhookClaimResult,
} from '../webhook-idempotency.js';
import { logOperationalMetric } from '../../shared/observability.js';
import { getBillingReminderTargets } from './authorization.js';
import {
  asTrimmedString,
  findCongregationBySubscription,
  getBillingAccessUpdate,
  getCongregationPrivateBillingRef,
  getCongregationRef,
  getEventClockUpdate,
  getEventTimestamp,
  getInvoiceUrl,
  getObjectMetadata,
  getSubscriptionItems,
  readPrivateBilling,
  resolveBillingEventEffect,
  resolveCustomerId,
  resolveSubscriptionId,
  getInvoiceSubscriptionId,
  timestampFromSeconds,
  updateCongregationFromSubscription,
  type BillingState,
  type PrivateBillingState,
  type StripeWebhookEvent,
} from './billing-state.js';
import {
  BILLING_HISTORY_COLLECTION,
  REGION,
  STRIPE_RUNTIME_SECRETS,
  STRIPE_WEBHOOK_SECRET,
  getSecret,
  getStripe,
  isBillingPlanKey,
  priceToPlanKey,
  type BillingPlanKey,
} from './stripe-client.js';

const MANAGED_EVENTS = new Set([
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.payment_action_required',
]);

const handleCheckoutCompleted = async (
  stripe: ReturnType<typeof getStripe>,
  session: Record<string, unknown>,
  event?: Pick<StripeWebhookEvent, 'id' | 'created'>
): Promise<string | null> => {
  const subscriptionId = resolveSubscriptionId(session.subscription);
  const metadata = getObjectMetadata(session);
  const congregationId = asTrimmedString(metadata.congregationId);
  if (!subscriptionId || !congregationId) return null;

  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ['items.data.price'],
  });
  return updateCongregationFromSubscription(
    { ...subscription },
    {
      congregationId,
      planKey: isBillingPlanKey(metadata.planKey) ? metadata.planKey : undefined,
    },
    event
  );
};

const handleInvoiceStatus = async (
  invoice: Record<string, unknown>,
  status: 'active' | 'past_due' | 'payment_action_required',
  lastPaymentStatus: 'paid' | 'payment_failed' | 'action_required',
  event?: Pick<StripeWebhookEvent, 'id' | 'created'>
): Promise<{ congregationId: string; paymentPending: boolean } | null> => {
  const subscriptionId = getInvoiceSubscriptionId(invoice);
  if (!subscriptionId) return null;
  const congregationId = await findCongregationBySubscription(subscriptionId);
  if (!congregationId) return null;

  const ref = getCongregationRef(congregationId);
  const privateRef = getCongregationPrivateBillingRef(congregationId);

  return getFirestore().runTransaction(async (transaction) => {
    const [snap, privateSnap] = await Promise.all([transaction.get(ref), transaction.get(privateRef)]);
    if (!snap.exists) {
      logger.info('[billing] invoice event for deleted congregation ignored', {
        congregationId,
        subscriptionId,
      });
      return null;
    }

    const existingBilling = (snap.data() as Record<string, unknown>).billing as
      | BillingState
      | undefined;
    const privateBilling = privateSnap.data() as PrivateBillingState | undefined;
    const effect = resolveBillingEventEffect({
      billing: existingBilling,
      privateBilling,
      source: 'invoice',
      subscriptionId,
      status,
      event,
    });
    if (effect === 'ignore') {
      logger.info('[billing] stale invoice event ignored', { congregationId, eventId: event?.id });
      return { congregationId, paymentPending: false };
    }

    if (effect === 'apply') {
      transaction.update(ref, {
        'billing.status': status,
        'billing.updatedAt': FieldValue.serverTimestamp(),
        ...getBillingAccessUpdate(status, existingBilling, getEventTimestamp(event)),
      });
    }
    transaction.set(
      privateRef,
      {
        lastPaymentStatus,
        lastInvoiceId: asTrimmedString(invoice.id),
        lastInvoiceUrl: getInvoiceUrl(invoice),
        lastStripeEventId: event?.id ?? null,
        ...getEventClockUpdate('invoice', privateBilling, subscriptionId, event),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    const currentStatus = effect === 'apply' ? status : existingBilling?.status ?? '';
    return { congregationId, paymentPending: !['active', 'trialing'].includes(currentStatus) };
  });
};

const getStripeObjectId = (value: Record<string, unknown>): string | null =>
  asTrimmedString(value.id);

const getStripeObjectCurrency = (value: Record<string, unknown>): string | null => {
  const currency = asTrimmedString(value.currency);
  return currency ? currency.toUpperCase() : null;
};

const getStripeObjectAmount = (value: Record<string, unknown>): number | null => {
  const cents =
    typeof value.amount_paid === 'number'
      ? value.amount_paid
      : typeof value.amount_due === 'number'
        ? value.amount_due
        : typeof value.total === 'number'
          ? value.total
          : typeof value.amount === 'number'
            ? value.amount
            : null;

  return typeof cents === 'number' && Number.isFinite(cents)
    ? Math.round(cents) / 100
    : null;
};

const getInvoiceCustomerId = (value: Record<string, unknown>): string | null =>
  resolveCustomerId(value.customer);

const getEventPlanKey = (
  value: Record<string, unknown>,
  currentBilling?: BillingState
): BillingPlanKey | undefined => {
  const metadataPlan = getObjectMetadata(value).planKey;
  if (isBillingPlanKey(metadataPlan)) return metadataPlan;

  const price = getSubscriptionItems(value)[0]?.price;
  const priceId =
    typeof price === 'object' && price !== null
      ? asTrimmedString((price as Record<string, unknown>).id)
      : null;

  return priceToPlanKey(priceId) ?? currentBilling?.planKey;
};

const historyStatusForEvent = (
  eventType: string,
  value: Record<string, unknown>
): string => {
  if (eventType === 'invoice.paid') return 'paid';
  if (eventType === 'invoice.payment_failed') return 'payment_failed';
  if (eventType === 'invoice.payment_action_required') return 'payment_action_required';
  return asTrimmedString(value.status) ?? eventType;
};

const writeBillingHistory = async (
  congregationId: string,
  event: StripeWebhookEvent,
  object: Record<string, unknown>
): Promise<void> => {
  const [congregationSnap, currentPrivateBilling] = await Promise.all([
    getCongregationRef(congregationId).get(),
    readPrivateBilling(congregationId),
  ]);
  const currentBilling = congregationSnap.exists
    ? ((congregationSnap.data() as Record<string, unknown>).billing as BillingState | undefined)
    : undefined;

  const subscriptionId =
    getInvoiceSubscriptionId(object) ??
    (event.type.startsWith('customer.subscription.') ? resolveSubscriptionId(object.id) : null) ??
    currentPrivateBilling?.stripeSubscriptionId ??
    null;

  await getCongregationRef(congregationId)
    .collection(BILLING_HISTORY_COLLECTION)
    .doc(event.id)
    .set(
      {
        provider: 'stripe',
        type: event.type,
        status: historyStatusForEvent(event.type, object),
        amount: getStripeObjectAmount(object),
        currency: getStripeObjectCurrency(object) ?? 'MXN',
        planKey: getEventPlanKey(object, currentBilling) ?? null,
        stripeEventId: event.id,
        stripeInvoiceId: event.type.startsWith('invoice.') ? getStripeObjectId(object) : null,
        stripeSubscriptionId: subscriptionId,
        stripeCustomerId:
          getInvoiceCustomerId(object) ??
          resolveCustomerId(object.customer) ??
          currentPrivateBilling?.stripeCustomerId ??
          null,
        hostedInvoiceUrl: getInvoiceUrl(object),
        createdAt: timestampFromSeconds(event.created) ?? FieldValue.serverTimestamp(),
        processedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
};

/** `key` identifica el aviso: repetirlo no crea otra notificacion ni otro push. */
const createBillingNotification = async (params: {
  congregationId: string;
  key: string;
  userIds: string[];
  title: string;
  body: string;
  metadata: Record<string, unknown>;
}): Promise<void> => {
  const uniqueUserIds = Array.from(new Set(params.userIds.filter((uid) => uid.trim().length > 0)));
  if (uniqueUserIds.length === 0) return;

  const db = getFirestore();
  const notificationsRef = getCongregationRef(params.congregationId).collection('notifications');
  const refs = uniqueUserIds.map((userId) =>
    notificationsRef.doc(
      `billing-${createHash('sha256').update(JSON.stringify([params.key, userId])).digest('hex')}`
    )
  );
  const existing = await db.getAll(...refs);
  if (existing.every((snap) => snap.exists)) return;

  const batch = db.batch();
  uniqueUserIds.forEach((userId, index) => {
    if (existing[index].exists) return;
    const notificationRef = refs[index];
    batch.create(notificationRef, {
      notificationId: notificationRef.id,
      congregationId: params.congregationId,
      userId,
      type: 'billing',
      category: 'platform',
      title: params.title,
      body: params.body,
      isRead: false,
      createdAt: FieldValue.serverTimestamp(),
      data: {
        url: '/(protected)/billing',
      },
      metadata: params.metadata,
    });
  });

  await batch.commit();
};

export const notifyPaymentFailed = async (
  congregationId: string,
  invoice: Record<string, unknown>,
  eventId: string
): Promise<void> => {
  const userIds = await getBillingReminderTargets(congregationId);
  await createBillingNotification({
    congregationId,
    key: eventId,
    userIds,
    title: 'Pago de OMP no procesado',
    body: 'No se pudo procesar el pago de OMP Suite. Actualiza el metodo de pago para evitar restricciones administrativas.',
    metadata: {
      billingEvent: 'invoice.payment_failed',
      invoiceId: asTrimmedString(invoice.id),
      invoiceUrl: getInvoiceUrl(invoice),
    },
  });
};

export const stripeWebhook = onRequest(
  { region: REGION, secrets: STRIPE_RUNTIME_SECRETS },
  async (request, response): Promise<void> => {
    if (request.method !== 'POST') {
      response.status(405).send('Method Not Allowed');
      return;
    }

    const stripe = getStripe();
    const signature = request.header('stripe-signature');
    if (!signature) {
      response.status(400).send('Missing Stripe signature');
      return;
    }

    let event: StripeWebhookEvent;
    try {
      event = stripe.webhooks.constructEvent(
        request.rawBody,
        signature,
        getSecret(STRIPE_WEBHOOK_SECRET)
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error('[billing] webhook signature verification failed', { message });
      response.status(400).send('Invalid Stripe signature');
      return;
    }

    if (!MANAGED_EVENTS.has(event.type)) {
      response.json({ received: true, ignored: true });
      return;
    }

    // Idempotencia: reclamamos el evento de forma atomica antes de procesarlo,
    // para no manejarlo (ni notificar) dos veces ante reentregas de Stripe.
    const eventClaimRef = getFirestore().collection(WEBHOOK_EVENTS_COLLECTION).doc(event.id);
    let claim: WebhookClaimResult;
    try {
      claim = await claimWebhookEvent(eventClaimRef, event.type);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error('[billing] webhook claim failed', { eventId: event.id, message });
      response.status(500).send('Webhook claim failed');
      return;
    }
    if (claim === 'in_progress') {
      // Otra entrega lo procesa: si se interrumpe, el reintento de Stripe lo retoma.
      response.status(409).send('Event is being processed');
      return;
    }
    if (claim === 'duplicate') {
      logger.info('[billing] webhook duplicate ignored', {
        eventId: event.id,
        eventType: event.type,
      });
      response.json({ received: true, duplicate: true });
      return;
    }

    const startedAt = Date.now();
    const logMetric = (failed: number) => logOperationalMetric('billing.stripe_webhook', {
      durationMs: Date.now() - startedAt, processed: 1, failed,
    });
    try {
      let congregationId: string | null = null;
      const eventObject: Record<string, unknown> = { ...event.data.object };

      if (event.type === 'checkout.session.completed') {
        congregationId = await handleCheckoutCompleted(stripe, eventObject, event);
      } else if (
        event.type === 'customer.subscription.created' ||
        event.type === 'customer.subscription.updated' ||
        event.type === 'customer.subscription.deleted'
      ) {
        congregationId = await updateCongregationFromSubscription(eventObject, undefined, event);
      } else {
        const result = await (event.type === 'invoice.paid'
          ? handleInvoiceStatus(eventObject, 'active', 'paid', event)
          : event.type === 'invoice.payment_failed'
            ? handleInvoiceStatus(eventObject, 'past_due', 'payment_failed', event)
            : handleInvoiceStatus(eventObject, 'payment_action_required', 'action_required', event));
        congregationId = result?.congregationId ?? null;
        if (result?.paymentPending && event.type !== 'invoice.paid') {
          await notifyPaymentFailed(result.congregationId, eventObject, event.id);
        }
      }

      if (congregationId) {
        await writeBillingHistory(congregationId, event, eventObject);
      }

      await markWebhookEventProcessed(eventClaimRef);
      logMetric(0);
      response.json({ received: true });
    } catch (error) {
      // Liberamos la reclamacion para que el reintento de Stripe vuelva a procesar
      // un evento que fallo a mitad de camino.
      await releaseWebhookEvent(eventClaimRef, event.id);
      logMetric(1);
      logger.error('[billing] webhook processing failed', {
        eventId: event.id,
        eventType: event.type,
        message: error instanceof Error ? error.message : String(error),
      });
      response.status(500).send('Webhook processing failed');
    }
  }
);

export const createBillingNotificationForSchedule = createBillingNotification;
