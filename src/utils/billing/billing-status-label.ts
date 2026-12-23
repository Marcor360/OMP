import type { I18nContextType } from '@/src/i18n/index';
import type { CongregationBillingState } from '@/src/types/billing';

export type BillingStatusTone = 'success' | 'warning' | 'error' | 'info' | 'muted';

/** Texto y tono del estado de cobro; nunca muestra el código interno de Stripe. */
export const describeBillingStatus = (
  t: I18nContextType['t'],
  billing: CongregationBillingState | undefined,
  exempt: boolean
): { label: string; tone: BillingStatusTone } => {
  if (exempt || billing?.status === 'exempt') return { label: t('billing.exempt'), tone: 'info' };
  if (!billing || !billing.enabled) return { label: t('billing.noActivePlan'), tone: 'muted' };
  const status = billing.status;
  if (status === 'active' || status === 'trialing') {
    return { label: t('billing.status.active'), tone: 'success' };
  }
  if (
    status === 'past_due' ||
    status === 'payment_action_required' ||
    status === 'unpaid' ||
    status === 'incomplete' ||
    status === 'incomplete_expired'
  ) {
    return { label: t('billing.status.pending'), tone: 'warning' };
  }
  if (status === 'canceled') return { label: t('billing.status.canceled'), tone: 'error' };
  return { label: t('billing.noStatus'), tone: 'muted' };
};
