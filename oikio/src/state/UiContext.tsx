import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

export type UpgradeReason = 'manual' | 'limit' | 'feature'

interface Ui {
  upgradeOpen: boolean
  upgradeReason: UpgradeReason
  openUpgrade: (reason?: UpgradeReason) => void
  closeUpgrade: () => void
  nudgeVisible: boolean
  /** Shows the gentle "running low" toast, at most once per page load. */
  showNudge: () => void
  dismissNudge: () => void
}

const UiContext = createContext<Ui | null>(null)

export function UiProvider({ children }: { children: ReactNode }) {
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [upgradeReason, setUpgradeReason] = useState<UpgradeReason>('manual')
  const [nudgeVisible, setNudgeVisible] = useState(false)
  const nudgeShown = useRef(false)

  const openUpgrade = useCallback((reason: UpgradeReason = 'manual') => {
    setUpgradeReason(reason)
    setUpgradeOpen(true)
    setNudgeVisible(false)
  }, [])
  const closeUpgrade = useCallback(() => setUpgradeOpen(false), [])
  const showNudge = useCallback(() => {
    if (nudgeShown.current) return
    nudgeShown.current = true
    setNudgeVisible(true)
  }, [])
  const dismissNudge = useCallback(() => setNudgeVisible(false), [])

  const value = useMemo<Ui>(
    () => ({ upgradeOpen, upgradeReason, openUpgrade, closeUpgrade, nudgeVisible, showNudge, dismissNudge }),
    [upgradeOpen, upgradeReason, openUpgrade, closeUpgrade, nudgeVisible, showNudge, dismissNudge],
  )
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>
}

export function useUi(): Ui {
  const ctx = useContext(UiContext)
  if (!ctx) throw new Error('useUi must be used inside <UiProvider>')
  return ctx
}
