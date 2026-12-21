import { calendarDaysUntil, planBillingReminder } from '../billing/stripe/billing-reminders.js';

const ts = (ms: number) => ({ toMillis: () => ms });
// 2026-12-21 08:00 en Ciudad de Mexico (UTC-6), hora del job diario.
const NOW = Date.UTC(2026, 11, 21, 14, 0, 0);
const DAY = 86_400_000;

const congregation = (billing: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  billing: { enabled: true, provider: 'stripe', status: 'active', ...billing },
  ...extra,
});

describe('calendarDaysUntil', () => {
  it('counts calendar days in Mexico City, not UTC', () => {
    // 2026-12-22 05:00 UTC sigue siendo 21 de diciembre en Ciudad de Mexico.
    expect(calendarDaysUntil(Date.UTC(2026, 11, 22, 5, 0, 0), NOW)).toBe(0);
    expect(calendarDaysUntil(Date.UTC(2026, 11, 22, 7, 0, 0), NOW)).toBe(1);
  });
});

describe('planBillingReminder', () => {
  it('announces the upcoming payment with its real date, not a fixed day', () => {
    const reminder = planBillingReminder('c1', congregation({ nextPaymentDate: ts(NOW + 5 * DAY) }), NOW);
    expect(reminder).toMatchObject({ kind: 'payment_upcoming', key: 'c1:2026-12-26:5' });
    expect(reminder?.body).toContain('26 de diciembre de 2026');
    expect(reminder?.body).not.toContain('dia 1');
  });

  it('announces the payment due today', () => {
    const reminder = planBillingReminder('c1', congregation({ nextPaymentDate: ts(NOW + 2 * 3_600_000) }), NOW);
    expect(reminder).toMatchObject({ kind: 'payment_due', key: 'c1:2026-12-21:0' });
  });

  it('stays quiet on other days', () => {
    expect(planBillingReminder('c1', congregation({ nextPaymentDate: ts(NOW + 3 * DAY) }), NOW)).toBeNull();
    expect(planBillingReminder('c1', congregation({}), NOW)).toBeNull();
  });

  it('warns the day before grace ends', () => {
    const reminder = planBillingReminder(
      'c1',
      congregation({ status: 'past_due', graceUntil: ts(NOW + DAY) }),
      NOW
    );
    expect(reminder).toMatchObject({ kind: 'grace_ending', key: 'c1:grace:2026-12-22:1' });
    expect(reminder?.body).toContain('22 de diciembre de 2026');
  });

  it('does not repeat grace warnings on other grace days', () => {
    expect(
      planBillingReminder('c1', congregation({ status: 'past_due', graceUntil: ts(NOW + 3 * DAY) }), NOW)
    ).toBeNull();
  });

  it('notifies the restriction once per episode, keyed by grace start', () => {
    const reminder = planBillingReminder(
      'c1',
      congregation({
        status: 'past_due',
        graceStartedAt: ts(NOW - 8 * DAY),
        graceUntil: ts(NOW - DAY),
      }),
      NOW
    );
    expect(reminder).toMatchObject({ kind: 'restricted', key: 'c1:restricted:2026-12-13' });
  });

  it('notifies restriction for terminal statuses without grace data', () => {
    expect(planBillingReminder('c1', congregation({ status: 'unpaid' }), NOW)).toMatchObject({
      kind: 'restricted',
      key: 'c1:restricted:unpaid',
    });
  });

  it('prefers the restriction notice over the payment reminder', () => {
    const reminder = planBillingReminder(
      'c1',
      congregation({ status: 'unpaid', nextPaymentDate: ts(NOW) }),
      NOW
    );
    expect(reminder?.kind).toBe('restricted');
  });

  it('ignores restriction while an exemption is active', () => {
    const reminder = planBillingReminder(
      'c1',
      congregation({ status: 'unpaid' }, { billingExemption: { exempt: true } }),
      NOW
    );
    expect(reminder).toBeNull();
  });
});
