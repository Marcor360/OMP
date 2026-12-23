import type { I18nContextType } from '@/src/i18n/index';
import type { CongregationBillingState } from '@/src/types/billing';
import { describeBillingStatus } from '@/src/utils/billing/billing-status-label';

const t = ((key: string) => key) as I18nContextType['t'];
const billing = (status: string, enabled = true) => ({ status, enabled }) as CongregationBillingState;

it.each([
  [billing('disabled', false), 'billing.noActivePlan'],
  [billing('active'), 'billing.status.active'],
  [billing('past_due'), 'billing.status.pending'],
  [billing('canceled'), 'billing.status.canceled'],
  [billing('estado_nuevo_de_stripe'), 'billing.noStatus'],
  [undefined, 'billing.noActivePlan'],
])('traduce el estado interno a un texto', (state, label) => {
  expect(describeBillingStatus(t, state, false).label).toBe(label);
});

it('la exención gana sobre el estado de Stripe', () => {
  expect(describeBillingStatus(t, billing('past_due'), true).label).toBe('billing.exempt');
});
