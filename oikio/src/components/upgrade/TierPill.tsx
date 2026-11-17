import { Sparkles } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useEntitlement } from '../../state/EntitlementContext'
import { useUi } from '../../state/UiContext'

const R = 7
const C = 2 * Math.PI * R

/** Always-visible hint of the current tier. Opens the upgrade sheet. */
export function TierPill({ className }: { className?: string }) {
  const { tier, limit, remaining } = useEntitlement()
  const { openUpgrade } = useUi()
  const isPro = tier === 'pro' || limit === null || remaining === null
  const fraction = isPro ? 1 : remaining / limit

  return (
    <button
      type="button"
      onClick={() => openUpgrade('manual')}
      aria-label={
        isPro
          ? 'Oikio Pro plan. Open plan details.'
          : `Freemium plan, ${remaining} of ${limit} generations left today. Open upgrade options.`
      }
      className={cn(
        'inline-flex h-8 items-center gap-2 rounded-full bg-zinc-900/[0.05] pl-2.5 pr-3 text-[13px] font-medium tracking-tight text-zinc-700 transition-colors hover:bg-zinc-900/10',
        className,
      )}
    >
      {isPro ? (
        <Sparkles className="size-3.5 text-sky-600" aria-hidden />
      ) : (
        <svg viewBox="0 0 18 18" className="size-4 -rotate-90" aria-hidden>
          <circle cx="9" cy="9" r={R} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="2.5" />
          <circle
            cx="9"
            cy="9"
            r={R}
            fill="none"
            stroke="#0071e3"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fraction)}
            style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.22,1,0.36,1)' }}
          />
        </svg>
      )}
      <span className="hidden sm:inline">{isPro ? 'Pro' : 'Freemium'}</span>
      {!isPro && (
        <span className="tabular-nums text-zinc-500">
          <span className="sm:hidden">{remaining}/{limit}</span>
          <span className="hidden sm:inline">{remaining} left</span>
        </span>
      )}
    </button>
  )
}
