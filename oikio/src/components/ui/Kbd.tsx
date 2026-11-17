import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function Kbd({ children, tone = 'dark' }: { children: ReactNode; tone?: 'dark' | 'light' }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 font-mono text-[11px] font-medium',
        tone === 'dark' ? 'bg-white/10 text-zinc-300' : 'bg-zinc-100 text-zinc-500 ring-1 ring-inset ring-zinc-200',
      )}
    >
      {children}
    </kbd>
  )
}
