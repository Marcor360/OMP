import type { BillingRestriction } from '@/functions/src/shared/billing-restriction';

export type BillingNotice = {
  kind: 'grace' | 'restricted';
  graceUntilMs: number | null;
  /** Solo quien puede ver Pagos recibe el acceso directo; el resto, a quien avisar. */
  canOpenBilling: boolean;
};

export type BillingNoticeAudience = {
  isAdminOrSupervisor: boolean;
  canViewBilling: boolean;
};

/**
 * La restriccion por cobro solo bloquea escrituras administrativas, asi que el
 * aviso es para quien administra o paga. Un usuario general no ve nada.
 */
export const resolveBillingNotice = (
  restriction: BillingRestriction | null | undefined,
  audience: BillingNoticeAudience
): BillingNotice | null => {
  if (!restriction || restriction.kind === 'none') return null;
  if (!audience.isAdminOrSupervisor && !audience.canViewBilling) return null;

  return {
    kind: restriction.kind,
    graceUntilMs: restriction.kind === 'grace' ? restriction.graceUntilMs : null,
    canOpenBilling: audience.canViewBilling,
  };
};
