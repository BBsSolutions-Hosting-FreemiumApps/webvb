import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Reveal } from '../ui/Reveal'

export function Section({
  id,
  tone = 'white',
  className,
  children,
}: {
  id?: string
  tone?: 'white' | 'subtle'
  className?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={cn('relative scroll-mt-4 py-24 sm:py-32', tone === 'subtle' ? 'bg-zinc-50' : 'bg-white', className)}>
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">{children}</div>
    </section>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  className,
}: {
  eyebrow: string
  title: ReactNode
  subtitle?: ReactNode
  className?: string
}) {
  return (
    <Reveal className={cn('mx-auto max-w-3xl text-center', className)}>
      <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-zinc-500">{eyebrow}</p>
      <h2 className="mt-4 text-balance text-4xl font-semibold tracking-[-0.035em] text-ink sm:text-6xl sm:leading-[1.04]">
        {title}
      </h2>
      {subtitle && <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-zinc-600">{subtitle}</p>}
    </Reveal>
  )
}
