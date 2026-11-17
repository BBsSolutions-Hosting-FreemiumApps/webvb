/**
 * Shared domain vocabulary. No React and no I/O in here: UI, state and services
 * all import from this file, never the other way round.
 */

export type ServiceId = 'hosting' | 'email' | 'webdesign' | 'ai'
export type Tier = 'freemium' | 'pro'
export type BillingInterval = 'monthly' | 'yearly'

export interface ServiceDefinition {
  id: ServiceId
  title: string
  /** One line, shown on the card. */
  tagline: string
  /** Shown in the expanded card. */
  description: string
  highlights: string[]
  stats: { label: string; value: string }[]
  /** Pushed into the sandbox prompt by "Open in Sandbox". */
  samplePrompt: string
  /** Short label for the sandbox mode selector. */
  modeLabel: string
}

export interface PlanFeature {
  label: string
  /** Which tiers include it. */
  tiers: Tier[]
}

export interface PlanDefinition {
  id: Tier
  name: string
  priceMonthly: number
  /** Effective per-month price when billed yearly. */
  priceYearlyPerMonth: number
  blurb: string
  /** `null` means unlimited. */
  generationsPerDay: number | null
}
