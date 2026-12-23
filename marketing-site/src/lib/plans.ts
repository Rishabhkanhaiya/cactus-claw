import rawPlans from '../../../shared/plans.json';

export interface SharedPlan {
  id: 'free' | 'pro' | 'team' | 'custom';
  name: string;
  tagline: string;
  pricingDisplay: string;
  billingCycleLabel: string;
  ctaLabel: string;
  ctaHref: string;
  highlight: boolean;
  rpmLimit: number | null;
  monthlySpendCapMicros: number | null;
  maxRequestCostMicros: number | null;
  publishedPriceCents: number | null;
  publishedCredits: number | null;
  features: string[];
  comingSoonFeatures: string[];
}

export const PLANS_CONFIG = rawPlans as {
  version: number;
  currency: string;
  creditUnitName: string;
  pricingStatus: string;
  billingLive: boolean;
  plans: SharedPlan[];
};
