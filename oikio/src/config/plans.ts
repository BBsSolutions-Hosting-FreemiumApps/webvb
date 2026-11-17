import type { PlanDefinition, PlanFeature } from '../types/domain'

/** Generations a Freemium user can run per day. Mirror this on the server. */
export const FREE_DAILY_LIMIT = 5

export const PLANS: Record<'freemium' | 'pro', PlanDefinition> = {
  freemium: {
    id: 'freemium',
    name: 'Freemium',
    priceMonthly: 0,
    priceYearlyPerMonth: 0,
    blurb: 'Everything you need to explore the sandbox.',
    generationsPerDay: FREE_DAILY_LIMIT,
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceMonthly: 29,
    priceYearlyPerMonth: 23,
    blurb: 'No ceiling, and a server of your own.',
    generationsPerDay: null,
  },
}

export const PLAN_FEATURES: PlanFeature[] = [
  { label: `${FREE_DAILY_LIMIT} sandbox generations a day`, tiers: ['freemium'] },
  { label: 'Unlimited sandbox generations', tiers: ['pro'] },
  { label: 'Dedicated anti-gravity server power', tiers: ['pro'] },
  { label: 'Shared edge hosting', tiers: ['freemium'] },
  { label: 'Dedicated sending IPs with warm-up', tiers: ['pro'] },
  { label: 'Custom domains and priority queue', tiers: ['pro'] },
  { label: 'Export code and DNS records', tiers: ['freemium', 'pro'] },
]
