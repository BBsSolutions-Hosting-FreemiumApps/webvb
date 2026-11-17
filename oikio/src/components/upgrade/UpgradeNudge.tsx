import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEntitlement } from '../../state/EntitlementContext'
import { useUi } from '../../state/UiContext'
import { SPRING } from '../../lib/motion'

/** One small toast, shown at most once, when the free allowance is nearly used. Easy to dismiss. */
export function UpgradeNudge() {
  const { nudgeVisible, dismissNudge, openUpgrade, upgradeOpen } = useUi()
  const { remaining, tier } = useEntitlement()
  const show = nudgeVisible && !upgradeOpen && tier === 'freemium'

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] sm:justify-end sm:px-6">
      <AnimatePresence>
        {show && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={SPRING}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border border-black/[0.06] bg-white/80 py-3 pl-4 pr-2.5 shadow-float backdrop-blur-xl"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-tight">
                {remaining === 0 ? 'No free generations left today' : `${remaining} free generation left today`}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">Pro removes the limit.</p>
            </div>
            <button
              type="button"
              onClick={() => openUpgrade('manual')}
              className="rounded-full bg-ink px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-zinc-700"
            >
              See Pro
            </button>
            <button
              type="button"
              onClick={dismissNudge}
              aria-label="Dismiss"
              className="flex size-7 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-ink"
            >
              <X className="size-4" aria-hidden />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
