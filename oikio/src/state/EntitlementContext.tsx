import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import { FREE_DAILY_LIMIT } from '../config/plans'
import { createSafeStorage, type KeyValueStore } from '../lib/storage'
import type { Tier } from '../types/domain'
import {
  ENTITLEMENT_KEY,
  canGenerate,
  consumeGeneration,
  remainingGenerations,
  restoreEntitlement,
  rollDay,
  setTier,
  type EntitlementState,
} from './entitlement'

type Action = { type: 'consume'; now: Date } | { type: 'tier'; tier: Tier; now: Date } | { type: 'roll'; now: Date }

function reducer(state: EntitlementState, action: Action): EntitlementState {
  const rolled = rollDay(state, action.now)
  switch (action.type) {
    case 'consume':
      return consumeGeneration(rolled)
    case 'tier':
      return setTier(rolled, action.tier)
    case 'roll':
      return rolled
  }
}

export interface Entitlement {
  tier: Tier
  /** Daily cap, or `null` for unlimited. */
  limit: number | null
  used: number
  /** Generations left today, or `null` for unlimited. */
  remaining: number | null
  canGenerate: boolean
  consume: () => void
  upgrade: () => void
  /** Prototype only: lets a reviewer flip back after trying Pro. */
  downgrade: () => void
}

const EntitlementContext = createContext<Entitlement | null>(null)

export interface EntitlementProviderProps {
  children: ReactNode
  store?: KeyValueStore
  /** Injectable clock for tests. */
  now?: () => Date
}

export function EntitlementProvider({ children, store, now = () => new Date() }: EntitlementProviderProps) {
  const storeRef = useRef<KeyValueStore>(store ?? createSafeStorage())
  const nowRef = useRef(now)
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    restoreEntitlement(storeRef.current.get(ENTITLEMENT_KEY), nowRef.current()),
  )

  useEffect(() => {
    storeRef.current.set(ENTITLEMENT_KEY, JSON.stringify(state))
  }, [state])

  // Roll the counter over if the tab stays open past midnight.
  useEffect(() => {
    const id = window.setInterval(() => dispatch({ type: 'roll', now: nowRef.current() }), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const consume = useCallback(() => dispatch({ type: 'consume', now: nowRef.current() }), [])
  const upgrade = useCallback(() => dispatch({ type: 'tier', tier: 'pro', now: nowRef.current() }), [])
  const downgrade = useCallback(() => dispatch({ type: 'tier', tier: 'freemium', now: nowRef.current() }), [])

  const value = useMemo<Entitlement>(
    () => ({
      tier: state.tier,
      limit: state.tier === 'pro' ? null : FREE_DAILY_LIMIT,
      used: state.used,
      remaining: remainingGenerations(state),
      canGenerate: canGenerate(state),
      consume,
      upgrade,
      downgrade,
    }),
    [state, consume, upgrade, downgrade],
  )

  return <EntitlementContext.Provider value={value}>{children}</EntitlementContext.Provider>
}

export function useEntitlement(): Entitlement {
  const ctx = useContext(EntitlementContext)
  if (!ctx) throw new Error('useEntitlement must be used inside <EntitlementProvider>')
  return ctx
}
