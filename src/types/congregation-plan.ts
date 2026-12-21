import {
  BILLING_PLAN_LABELS,
  type BillingPlanKey,
} from '@/src/types/billing';

export type CongregationPlanId = BillingPlanKey;
export const CONGREGATION_PLAN_LABELS = BILLING_PLAN_LABELS;

export interface CongregationPlanUsage {
  congregationId: string;
  planId: CongregationPlanId;
  planLabel: string;
  activeUsersLimit: number;
  activeUsersCount: number;
  remainingActiveUsers: number;
}
