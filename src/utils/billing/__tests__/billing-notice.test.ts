import { resolveBillingNotice } from '@/src/utils/billing/billing-notice';

const admin = { isAdminOrSupervisor: true, canViewBilling: false };
const treasurer = { isAdminOrSupervisor: false, canViewBilling: true };
const member = { isAdminOrSupervisor: false, canViewBilling: false };

describe('resolveBillingNotice', () => {
  it('shows nothing when billing is fine or unknown', () => {
    expect(resolveBillingNotice({ kind: 'none' }, admin)).toBeNull();
    expect(resolveBillingNotice(undefined, admin)).toBeNull();
  });

  it('hides the notice from general users', () => {
    expect(resolveBillingNotice({ kind: 'restricted' }, member)).toBeNull();
  });

  it('tells administrators without billing access who to contact', () => {
    expect(resolveBillingNotice({ kind: 'restricted' }, admin)).toEqual({
      kind: 'restricted',
      graceUntilMs: null,
      canOpenBilling: false,
    });
  });

  it('gives billing viewers the grace end date and a shortcut to billing', () => {
    expect(resolveBillingNotice({ kind: 'grace', graceUntilMs: 42 }, treasurer)).toEqual({
      kind: 'grace',
      graceUntilMs: 42,
      canOpenBilling: true,
    });
  });
});
