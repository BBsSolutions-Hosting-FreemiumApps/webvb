import { cn } from '../../lib/cn'

/** The mark: a ring with one body in orbit. Nothing is anchored to the ground. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7', className)}>
      <rect width="32" height="32" rx="9" fill="#1d1d1f" />
      <circle cx="16" cy="16" r="7" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="23" cy="9" r="2.4" fill="#7dd3fc" />
    </svg>
  )
}

export function Logo({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cn('text-[17px] font-semibold tracking-tight', onDark ? 'text-white' : 'text-ink')}>
        Oikio
        <span className="ml-1.5 hidden font-normal text-zinc-500 sm:inline">freemiumapp</span>
      </span>
    </span>
  )
}
