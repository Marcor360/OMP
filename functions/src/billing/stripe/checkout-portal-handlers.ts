import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import {
  assertBillingActor,
  assertBillingViewer,
  type RequesterProfile,
} from './authorization.js';
import {
  asTrimmedString,
  getCongregationPrivateBillingRef,
  isBillingExempt,
  parseCheckoutPayload,
  parsePortalPayload,
  readCongregation,
  readPrivateBilling,
} from './billing-state.js';
import {
  PLAN_LIMITS,
  PLAN_PRICES_MXN,
  REGION,
  STRIPE_RUNTIME_SECRETS,
  getDefaultUrl,
  getNextFirstOfMonthUnix,
  getPriceId,
  getStripe,
} from './stripe-client.js';

const ensureStripeCustomer = async (params: {
  stripe: ReturnType<typeof getStripe>;
  congregationId: string;
  congregationData: Record<string, unknown>;
  requester: RequesterProfile;
  existingCustomerId?: string | null;
}): Promise<string> => {
  const existing = asTrimmedString(params.existingCustomerId ?? null);
  if (existing) return existing;

  const name =
    asTrimmedString(params.congregationData.displayName) ??
    asTrimmedString(params.congregationData.name) ??
    params.congregationId;
  const customer = await params.stripe.customers.create({
    name,
    email: asTrimmedString(params.requester.email) ?? undefined,
    metadata: {
      congregationId: params.congregationId,
    },
  });
  return customer.id;
};

const REPLACEABLE_SUBSCRIPTION_STATUSES = new Set(['canceled', 'incomplete', 'incomplete_expired']);

/** Evita cobrar dos veces: un plan vigente o con adeudo se gestiona en el portal. */
const assertNoOpenSubscription = async (
  stripe: ReturnType<typeof getStripe>,
  customerId: string
): Promise<void> => {
  const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
  if (subscriptions.data.some(({ status }) => !REPLACEABLE_SUBSCRIPTION_STATUSES.has(status))) {
    throw new HttpsError('failed-precondition', 'La congregacion ya tiene una suscripcion vigente.');
  }
};

export const getStripeBillingUsage = onCall(
  { region: REGION },
  async (request): Promise<{ activeUsersCount: number }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }
    const payload = parsePortalPayload(request.data);
    await assertBillingViewer(request.auth.uid, payload.congregationId);

    const snap = await getFirestore()
      .collection('users')
      .where('congregationId', '==', payload.congregationId)
      .where('isActive', '==', true)
      .count()
      .get();

    return { activeUsersCount: snap.data().count };
  }
);

export const createStripeCheckoutSession = onCall(
  { region: REGION, secrets: STRIPE_RUNTIME_SECRETS },
  async (request): Promise<{ url: string }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = parseCheckoutPayload(request.data);
    const requester = await assertBillingActor(request.auth.uid, payload.congregationId);
    const { data } = await readCongregation(payload.congregationId);
    if (isBillingExempt(data)) {
      throw new HttpsError('failed-precondition', 'Esta congregacion esta exenta de cobro.');
    }

    const stripe = getStripe();
    const existingPrivateBilling = await readPrivateBilling(payload.congregationId);
    const customerId = await ensureStripeCustomer({
      stripe,
      congregationId: payload.congregationId,
      congregationData: data,
      requester,
      existingCustomerId: existingPrivateBilling?.stripeCustomerId,
    });
    // El plan, su limite y el acceso solo cambian cuando el webhook confirma el pago.
    await getCongregationPrivateBillingRef(payload.congregationId).set(
      { stripeCustomerId: customerId, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    await assertNoOpenSubscription(stripe, customerId);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      client_reference_id: payload.congregationId,
      line_items: [
        {
          price: getPriceId(payload.planKey),
          quantity: 1,
        },
      ],
      subscription_data: {
        billing_cycle_anchor: getNextFirstOfMonthUnix(),
        proration_behavior: 'create_prorations',
        metadata: {
          congregationId: payload.congregationId,
          planKey: payload.planKey,
          activeUsersLimit: String(PLAN_LIMITS[payload.planKey]),
          monthlyPriceMxn: String(PLAN_PRICES_MXN[payload.planKey]),
        },
      },
      metadata: {
        congregationId: payload.congregationId,
        planKey: payload.planKey,
        requesterUid: requester.uid,
      },
      success_url: getDefaultUrl('/success'),
      cancel_url: getDefaultUrl('/cancel'),
    });

    if (!session.url) {
      throw new HttpsError('internal', 'Stripe no devolvio URL de Checkout.');
    }

    return { url: session.url };
  }
);

export const createStripePortalSession = onCall(
  { region: REGION, secrets: STRIPE_RUNTIME_SECRETS },
  async (request): Promise<{ url: string }> => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesion.');
    }

    const payload = parsePortalPayload(request.data);
    await assertBillingActor(request.auth.uid, payload.congregationId);
    const { data } = await readCongregation(payload.congregationId);
    if (isBillingExempt(data)) {
      throw new HttpsError('failed-precondition', 'Esta congregacion esta exenta de cobro.');
    }

    const privateBilling = await readPrivateBilling(payload.congregationId);
    const customerId = asTrimmedString(privateBilling?.stripeCustomerId);
    if (!customerId) {
      throw new HttpsError('failed-precondition', 'Esta congregacion aun no tiene cliente Stripe.');
    }

    const session = await getStripe().billingPortal.sessions.create({
      customer: customerId,
      return_url: getDefaultUrl(''),
    });

    return { url: session.url };
  }
);
