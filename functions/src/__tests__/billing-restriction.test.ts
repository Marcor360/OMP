import { resolveBillingRestriction } from '../shared/billing-restriction.js';

const NOW = Date.UTC(2026, 11, 21, 12, 0, 0);
const ts = (millis: number) => ({ toMillis: () => millis });
const DAY = 86_400_000;

const stripe = (billing: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  billing: { provider: 'stripe', ...billing },
  ...extra,
});

describe('resolveBillingRestriction', () => {
  it('returns none without stripe billing', () => {
    expect(resolveBillingRestriction({}, NOW)).toEqual({ kind: 'none' });
    expect(resolveBillingRestriction({ billing: { status: 'unpaid' } }, NOW)).toEqual({ kind: 'none' });
  });

  it('returns none for an active subscription', () => {
    expect(resolveBillingRestriction(stripe({ status: 'active' }), NOW)).toEqual({ kind: 'none' });
  });

  it.each(['unpaid', 'canceled', 'incomplete_expired'])('restricts status %s', (status) => {
    expect(resolveBillingRestriction(stripe({ status }), NOW)).toEqual({ kind: 'restricted' });
  });

  it('restricts when adminRestricted is set', () => {
    expect(
      resolveBillingRestriction(stripe({ status: 'active', adminRestricted: true }), NOW)
    ).toEqual({ kind: 'restricted' });
  });

  it('reports grace with its end date while it lasts', () => {
    expect(
      resolveBillingRestriction(stripe({ status: 'past_due', graceUntil: ts(NOW + 3 * DAY) }), NOW)
    ).toEqual({ kind: 'grace', graceUntilMs: NOW + 3 * DAY });
  });

  it('reports grace without date when graceUntil is missing (rules do not restrict)', () => {
    expect(resolveBillingRestriction(stripe({ status: 'incomplete' }), NOW)).toEqual({
      kind: 'grace',
      graceUntilMs: null,
    });
  });

  it('restricts once grace has ended, even without a webhook', () => {
    expect(
      resolveBillingRestriction(stripe({ status: 'past_due', graceUntil: ts(NOW) }), NOW)
    ).toEqual({ kind: 'restricted' });
  });

  it('ignores restriction while an exemption is active', () => {
    const data = stripe({ status: 'unpaid' }, { billingExemption: { exempt: true } });
    expect(resolveBillingRestriction(data, NOW)).toEqual({ kind: 'none' });
  });

  it('applies restriction after the exemption expires', () => {
    const data = stripe(
      { status: 'unpaid' },
      { billingExemption: { exempt: true, expiresAt: ts(NOW - DAY) } }
    );
    expect(resolveBillingRestriction(data, NOW)).toEqual({ kind: 'restricted' });
  });
});
