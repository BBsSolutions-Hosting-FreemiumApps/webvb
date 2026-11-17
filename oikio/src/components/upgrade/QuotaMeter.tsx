import { InfinityIcon } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useEntitlement } from '../../state/EntitlementContext'

/** Row of pips: one per free generation, filled while it is still available. */
export function QuotaMeter({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  const { tier, limit, remaining } = useEntitlement()
  const text = tone === 'dark' ? 'text-zinc-400' : 'text-zinc-500'

  if (tier === 'pro' || limit === null || remaining === null) {
    return (
      <span className={cn('inline-flex items-center gap-1.5 text-xs', tone === 'dark' ? 'text-sky-200' : 'text-sky-700', className)}>
        <InfinityIcon className="size-4" aria-hidden />
        Unlimited generations
      </span>
    )
  }

  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: limit }, (_, i) => i < remaining).map((filled, i) => (
          <span
            key={i}
            className={cn(
              'h-3.5 w-1.5 rounded-full transition-colors duration-500',
              filled ? (tone === 'dark' ? 'bg-sky-300' : 'bg-ink') : tone === 'dark' ? 'bg-white/15' : 'bg-zinc-200',
            )}
          />
        ))}
      </div>
      <span className={cn('text-xs tabular-nums', text)} aria-live="polite">
        {remaining} of {limit} free left today
      </span>
    </div>
  )
}
