import type { CallableRequest } from 'firebase-functions/v2/https';

import { setBillingExemptionByRootAdmin } from '../billing/admin-exemption.js';
import { createStripeCheckoutSession, createStripePortalSession } from '../billing/stripe/checkout-portal-handlers.js';
import { adminDb } from '../config/firebaseAdmin.js';

const stripe = {
  customers: { create: jest.fn(async () => ({ id: 'cus_new' })) },
  subscriptions: { list: jest.fn(async (): Promise<{ data: { status: string }[] }> => ({ data: [] })) },
  checkout: { sessions: { create: jest.fn(async () => ({ url: 'https://checkout.test' })) } },
  billingPortal: { sessions: { create: jest.fn(async () => ({ url: 'https://portal.test' })) } },
};

jest.mock('../billing/stripe/stripe-client.js', () => ({
  ...jest.requireActual('../billing/stripe/stripe-client.js'),
  getStripe: () => stripe,
  getPriceId: (planKey: string) => `price_${planKey}`,
  getDefaultUrl: (path: string) => `https://app.test${path}`,
}));
jest.setTimeout(30_000);

const suite = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

suite('contratar un plan', () => {
  const restricted = {
    enabled: true, provider: 'stripe', status: 'unpaid', planKey: 'omp_80', activeUsersLimit: 100, adminRestricted: true,
  };
  let congregation: FirebaseFirestore.DocumentReference;
  let uid: string;

  const run = (callable: { run: (request: CallableRequest) => unknown }, data: Record<string, unknown> = {}) =>
    Promise.resolve().then(() => callable.run({
      auth: { uid, token: {} }, data: { congregationId: congregation.id, ...data },
    } as unknown as CallableRequest));
  const seed = async (data: Record<string, unknown>) => {
    congregation = adminDb.collection('congregations').doc();
    uid = `payer-${congregation.id}`;
    await congregation.set({ name: 'Prueba', ...data });
    await adminDb.collection('users').doc(uid).set({
      congregationId: congregation.id, isActive: true, role: 'admin', email: 'payer@example.com',
      permissions: { pagos: { manage: true, create: true } }, isPrimaryAdmin: true,
    });
  };

  beforeEach(() => jest.clearAllMocks());

  it('abrir el pago no levanta la restricción ni concede el plan', async () => {
    await seed({ billing: restricted });
    await expect(run(createStripeCheckoutSession, { planKey: 'omp_250' })).resolves.toEqual({ url: 'https://checkout.test' });

    expect((await congregation.get()).get('billing')).toEqual(restricted);
    expect((await congregation.collection('private').doc('billing').get()).get('stripeCustomerId')).toBe('cus_new');
  });

  it.each(['active', 'trialing', 'past_due', 'unpaid', 'paused'])(
    'no crea una segunda suscripción si hay una %s',
    async (status) => {
      await seed({ billing: restricted });
      stripe.subscriptions.list.mockResolvedValueOnce({ data: [{ status }] });
      await expect(run(createStripeCheckoutSession, { planKey: 'omp_80' })).rejects.toMatchObject({
        code: 'failed-precondition', message: 'La congregacion ya tiene una suscripcion vigente.',
      });
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['restringida por falta de pago', {}],
    ['pausada por la administración', { lifecycleStatus: 'paused' }],
    ['con una exención vencida', { billingExemption: { exempt: true, expiresAt: new Date('2020-01-01') } }],
  ])('una congregación %s puede abrir el portal para ponerse al día', async (_case, data) => {
    await seed({ billing: restricted, ...data });
    await congregation.collection('private').doc('billing').set({ stripeCustomerId: 'cus_1' });
    await expect(run(createStripePortalSession)).resolves.toEqual({ url: 'https://portal.test' });
    expect((await congregation.get()).get('billing.adminRestricted')).toBe(true);
  });

  it('una congregación exenta conserva su estado de cobro para cuando termine la exención', async () => {
    await seed({ billing: restricted, billingExemption: { exempt: true } });
    for (const callable of [createStripeCheckoutSession, createStripePortalSession]) {
      await expect(run(callable, { planKey: 'omp_80' })).rejects.toMatchObject({ code: 'failed-precondition' });
    }
    expect((await congregation.get()).get('billing')).toEqual(restricted);
  });

  it('deja registro de quién concede o retira una exención', async () => {
    await seed({ billing: restricted });
    await run(setBillingExemptionByRootAdmin, { exempt: true });
    expect((await congregation.get()).get('billingExemption')).toMatchObject({ exempt: true, grantedBy: uid });
    await run(setBillingExemptionByRootAdmin, { exempt: false });
    expect((await congregation.get()).get('billingExemption')).toBeUndefined();

    const logs = await congregation.collection('changeLogs').get();
    expect(logs.docs.map((log) => [log.get('action'), log.get('performedBy')]).sort()).toEqual([
      ['billing_exemption_granted', uid], ['billing_exemption_revoked', uid],
    ]);
  });
});
