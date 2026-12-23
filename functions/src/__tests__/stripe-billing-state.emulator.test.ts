/**
 * El webhook y los recordatorios deben escribir dentro del mapa `billing`, que es
 * lo que leen la app y las reglas, y no en campos raíz llamados `billing.status`.
 */
import { Timestamp } from 'firebase-admin/firestore';
import Stripe from 'stripe';

import { sendBillingPaymentReminders } from '../billing/stripe/scheduled-jobs.js';
import { stripeWebhook } from '../billing/stripe/webhook-handlers.js';
import { adminDb } from '../config/firebaseAdmin.js';
import { resolveBillingRestriction } from '../shared/billing-restriction.js';

const suite = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

const WEBHOOK_SECRET = 'whsec_omp_synthetic';
const DAY_SECONDS = 86_400;
const originalEnv = process.env;

jest.setTimeout(30_000);

const nowSeconds = () => Math.floor(Date.now() / 1000);

const deliver = async (
  type: string,
  object: Record<string, unknown>,
  { created = nowSeconds(), id = `evt_${adminDb.collection('_').doc().id}` } = {}
): Promise<number> => {
  const payload = JSON.stringify({
    id,
    type,
    created,
    data: { object },
  });
  const signature = new Stripe('sk_test_synthetic').webhooks.generateTestHeaderString({
    payload,
    secret: WEBHOOK_SECRET,
  });

  return new Promise((resolve, reject) => {
    let statusCode = 200;
    const response = {
      status: (code: number) => {
        statusCode = code;
        return response;
      },
      send: () => resolve(statusCode),
      json: () => resolve(statusCode),
      on: () => response,
    };
    const request = {
      method: 'POST',
      headers: {},
      header: () => signature,
      rawBody: Buffer.from(payload),
    };
    Promise.resolve(stripeWebhook(request as never, response as never)).catch(reject);
  });
};

const seedCongregation = async (billing: Record<string, unknown>) => {
  const ref = adminDb.collection('congregations').doc();
  const subscriptionId = `sub_${ref.id}`;
  await ref.set({ name: 'Prueba', billing: { enabled: true, provider: 'stripe', ...billing } });
  await ref.collection('private').doc('billing').set({ stripeSubscriptionId: subscriptionId });
  return { ref, subscriptionId };
};

const readBilling = async (ref: FirebaseFirestore.DocumentReference) => {
  const data = (await ref.get()).data() ?? {};
  expect(Object.keys(data).filter((key) => key.includes('.'))).toEqual([]);
  return { data, billing: data.billing as Record<string, unknown> };
};

suite('estado de cobro escrito desde Stripe', () => {
  beforeAll(() => {
    process.env = {
      ...originalEnv,
      STRIPE_SECRET_KEY: 'sk_test_synthetic',
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('activa el plan al crearse la suscripción y conserva el resto de billing', async () => {
    const { ref, subscriptionId } = await seedCongregation({
      status: 'checkout_pending',
      reminderKeys: ['previo'],
    });
    const periodEnd = nowSeconds() + 30 * DAY_SECONDS;

    await expect(
      deliver('customer.subscription.created', {
        id: subscriptionId,
        status: 'active',
        customer: 'cus_1',
        metadata: { congregationId: ref.id, planKey: 'omp_150' },
        items: { data: [{ current_period_start: nowSeconds(), current_period_end: periodEnd }] },
      })
    ).resolves.toBe(200);

    const { billing } = await readBilling(ref);
    expect(billing).toMatchObject({
      status: 'active',
      planKey: 'omp_150',
      activeUsersLimit: 170,
      adminRestricted: false,
      reminderKeys: ['previo'],
    });
    expect((billing.nextPaymentDate as Timestamp).seconds).toBe(periodEnd);
  });

  it('refleja un pago fallido con su periodo de gracia y lo limpia al pagar', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'active' });

    await expect(
      deliver('invoice.payment_failed', { id: 'in_1', subscription: subscriptionId })
    ).resolves.toBe(200);
    const failed = await readBilling(ref);
    expect(failed.billing.status).toBe('past_due');
    expect(resolveBillingRestriction(failed.data).kind).toBe('grace');

    await expect(
      deliver('invoice.paid', { id: 'in_1', subscription: subscriptionId })
    ).resolves.toBe(200);
    const paid = await readBilling(ref);
    expect(paid.billing).toMatchObject({ status: 'active', graceUntil: null });
    expect(resolveBillingRestriction(paid.data).kind).toBe('none');
  });

  it('no renueva la gracia vencida cuando Stripe reintenta el cobro', async () => {
    const graceUntil = Timestamp.fromMillis(Date.now() - DAY_SECONDS * 1000);
    const { ref, subscriptionId } = await seedCongregation({
      status: 'past_due',
      graceStartedAt: Timestamp.fromMillis(graceUntil.toMillis() - 5 * DAY_SECONDS * 1000),
      graceUntil,
    });

    await deliver('invoice.payment_failed', { id: 'in_1', subscription: subscriptionId });

    const retried = await readBilling(ref);
    expect((retried.billing.graceUntil as Timestamp).toMillis()).toBe(graceUntil.toMillis());
    expect(resolveBillingRestriction(retried.data).kind).toBe('restricted');

    await deliver('invoice.paid', { id: 'in_1', subscription: subscriptionId });
    await deliver('invoice.payment_failed', { id: 'in_2', subscription: subscriptionId });

    const nextDebt = await readBilling(ref);
    expect(resolveBillingRestriction(nextDebt.data).kind).toBe('grace');
  });

  it('restringe la administración al cancelarse la suscripción', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'active' });

    await expect(
      deliver('customer.subscription.deleted', {
        id: subscriptionId,
        status: 'canceled',
        metadata: { congregationId: ref.id },
      })
    ).resolves.toBe(200);

    const { data } = await readBilling(ref);
    expect(resolveBillingRestriction(data).kind).toBe('restricted');
  });

  it('ignora los eventos atrasados que ya no reflejan el estado actual', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'past_due' });
    await deliver('invoice.paid', { id: 'in_1', subscription: subscriptionId });
    await deliver('invoice.payment_failed', { id: 'in_1', subscription: subscriptionId }, {
      created: nowSeconds() - 60, id: `evt_late_${ref.id}`,
    });

    expect((await readBilling(ref)).billing.status).toBe('active');
    expect((await ref.collection('notifications').get()).size).toBe(0);
    expect((await ref.collection('billingHistory').doc(`evt_late_${ref.id}`).get()).exists).toBe(true);
  });

  it('aplica el periodo y el plan aunque la factura más reciente llegue antes', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'past_due', planKey: 'omp_80', activeUsersLimit: 100 });
    const metadata = { congregationId: ref.id, planKey: 'omp_150' };
    const periodEnd = nowSeconds() + 30 * DAY_SECONDS;

    await deliver('invoice.paid', { id: 'in_1', subscription: subscriptionId });
    await deliver('customer.subscription.updated', {
      id: subscriptionId, status: 'past_due', metadata,
      items: { data: [{ current_period_start: nowSeconds(), current_period_end: periodEnd }] },
    }, { created: nowSeconds() - 5 });

    const { data, billing } = await readBilling(ref);
    expect(billing).toMatchObject({ status: 'active', planKey: 'omp_150', activeUsersLimit: 170 });
    expect((billing.nextPaymentDate as Timestamp).seconds).toBe(periodEnd);
    expect(resolveBillingRestriction(data).kind).toBe('none');

    await deliver('customer.subscription.updated', {
      id: subscriptionId, status: 'active', metadata: { ...metadata, planKey: 'omp_80' },
    }, { created: nowSeconds() - 60 });
    expect((await readBilling(ref)).billing.planKey).toBe('omp_150');
  });

  it('avisa del pago fallido aunque la suscripción más reciente llegue antes', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'active' });
    await adminDb.collection('users').add({ congregationId: ref.id, isActive: true, role: 'admin' });
    await deliver('customer.subscription.updated', {
      id: subscriptionId, status: 'past_due', metadata: { congregationId: ref.id },
    });
    await deliver('invoice.payment_failed', { id: 'in_1', subscription: subscriptionId }, { created: nowSeconds() - 5 });

    expect((await ref.collection('private').doc('billing').get()).get('lastPaymentStatus')).toBe('payment_failed');
    expect((await ref.collection('notifications').get()).size).toBe(1);
  });

  it('activa la suscripción nueva aunque la cancelación de la anterior llegue antes', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'active' });
    const metadata = { congregationId: ref.id };
    await deliver('customer.subscription.deleted', { id: subscriptionId, status: 'canceled', metadata });
    await deliver('customer.subscription.created', { id: `${subscriptionId}_new`, status: 'incomplete', metadata }, { created: nowSeconds() - 30 });
    await deliver('customer.subscription.updated', { id: `${subscriptionId}_new`, status: 'active', metadata }, { created: nowSeconds() - 20 });

    expect(resolveBillingRestriction((await readBilling(ref)).data).kind).toBe('none');
  });

  it('una factura pagada no reactiva una suscripción cancelada', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'canceled', adminRestricted: true });
    await deliver('invoice.paid', { id: 'in_1', subscription: subscriptionId });

    expect(resolveBillingRestriction((await readBilling(ref)).data).kind).toBe('restricted');
  });

  it('cancelar una suscripción antigua no afecta a la vigente, y una nueva sustituye a la cancelada', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'active' });
    const metadata = { congregationId: ref.id };
    await deliver('customer.subscription.deleted', { id: 'sub_old', status: 'canceled', metadata });
    expect((await readBilling(ref)).billing.status).toBe('active');

    await deliver('customer.subscription.deleted', { id: subscriptionId, status: 'canceled', metadata });
    await deliver('customer.subscription.created', { id: `${subscriptionId}_new`, status: 'incomplete', metadata });
    expect(resolveBillingRestriction((await readBilling(ref)).data).kind).toBe('restricted');

    await deliver('customer.subscription.updated', { id: `${subscriptionId}_new`, status: 'active', metadata });
    expect(resolveBillingRestriction((await readBilling(ref)).data).kind).toBe('none');
  });

  it('no repite el aviso de pago fallido si el evento se procesa de nuevo', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'active' });
    await adminDb.collection('users').add({ congregationId: ref.id, isActive: true, role: 'admin' });
    const id = `evt_again_${ref.id}`;
    const invoice = { id: 'in_1', subscription: subscriptionId };

    await deliver('invoice.payment_failed', invoice, { id });
    await adminDb.collection('stripeWebhookEvents').doc(id).delete();
    await deliver('invoice.payment_failed', invoice, { id });
    expect((await ref.collection('notifications').get()).size).toBe(1);

    await adminDb.collection('stripeWebhookEvents').doc(id).update({
      status: 'processing', receivedAt: Timestamp.now(),
    });
    await expect(deliver('invoice.payment_failed', invoice, { id })).resolves.toBe(409);
  });

  it('no recrea una congregación borrada al llegar su última factura', async () => {
    const { ref, subscriptionId } = await seedCongregation({ status: 'active' });
    await ref.delete();

    await expect(
      deliver('invoice.payment_failed', { id: 'in_2', subscription: subscriptionId })
    ).resolves.toBe(200);

    expect((await ref.get()).exists).toBe(false);
  });

  it('no envía recordatorios a una congregación bloqueada', async () => {
    const { ref } = await seedCongregation({ status: 'active', nextPaymentDate: Timestamp.now() });
    await ref.update({ lifecycleStatus: 'blocked' });
    await adminDb.collection('users').add({ congregationId: ref.id, isActive: true, role: 'admin' });

    await sendBillingPaymentReminders.run({} as never);
    expect((await ref.collection('notifications').get()).size).toBe(0);
  });

  it('no repite el recordatorio de pago del mismo día', async () => {
    const { ref } = await seedCongregation({
      status: 'active',
      nextPaymentDate: Timestamp.now(),
    });
    await adminDb.collection('users').add({
      congregationId: ref.id,
      isActive: true,
      role: 'admin',
      servicePosition: 'coordinador',
      permissions: { pagos: { view: true } },
    });

    await sendBillingPaymentReminders.run({} as never);
    await sendBillingPaymentReminders.run({} as never);

    const { billing } = await readBilling(ref);
    expect(billing.reminderKeys).toHaveLength(1);
    expect((await ref.collection('notifications').get()).size).toBe(1);
  });
});
