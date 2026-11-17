import { FREE_DAILY_LIMIT } from '../config/plans'
import type { Tier } from '../types/domain'

/**
 * Freemium entitlement as pure functions. The React wrapper lives in EntitlementContext.tsx.
 *
 * TODO: [Agent Instruction] This is client-side and therefore advisory only. When accounts exist, the
 * server must own `tier` and the daily counter (and return 429 + a Retry-After once the limit is hit);
 * this module then becomes a cache of what the API reports, not the source of truth.
 */
export interface EntitlementState {
  tier: Tier
  used: number
  /** Local calendar day the counter belongs to, YYYY-MM-DD. */
  day: string
}

export const ENTITLEMENT_KEY = 'oikio:entitlement:v1'

export function dayKey(now: Date): string {
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${m}-${d}`
}

export function initialEntitlement(now: Date): EntitlementState {
  return { tier: 'freemium', used: 0, day: dayKey(now) }
}

/** Parse whatever was in storage; anything unexpected resets to a fresh Freemium state. */
export function restoreEntitlement(raw: string | null, now: Date): EntitlementState {
  if (!raw) return initialEntitlement(now)
  try {
    const parsed = JSON.parse(raw) as Partial<EntitlementState>
    const tier: Tier = parsed.tier === 'pro' ? 'pro' : 'freemium'
    const used = typeof parsed.used === 'number' && parsed.used >= 0 ? Math.floor(parsed.used) : 0
    const day = typeof parsed.day === 'string' ? parsed.day : dayKey(now)
    return rollDay({ tier, used, day }, now)
  } catch {
    return initialEntitlement(now)
  }
}

/** The daily counter resets when the local day changes. */
export function rollDay(state: EntitlementState, now: Date): EntitlementState {
  const today = dayKey(now)
  return state.day === today ? state : { ...state, used: 0, day: today }
}

/** Generations left today, or `null` when unlimited. */
export function remainingGenerations(state: EntitlementState, limit = FREE_DAILY_LIMIT): number | null {
  if (state.tier === 'pro') return null
  return Math.max(0, limit - state.used)
}

export function canGenerate(state: EntitlementState, limit = FREE_DAILY_LIMIT): boolean {
  const left = remainingGenerations(state, limit)
  return left === null || left > 0
}

export function consumeGeneration(state: EntitlementState): EntitlementState {
  return state.tier === 'pro' ? state : { ...state, used: state.used + 1 }
}

export function setTier(state: EntitlementState, tier: Tier): EntitlementState {
  return { ...state, tier }
}
