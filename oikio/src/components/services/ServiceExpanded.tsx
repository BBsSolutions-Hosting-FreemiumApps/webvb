import { useRef } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Check, Terminal, X } from 'lucide-react'
import { FREE_DAILY_LIMIT } from '../../config/plans'
import { useDialogBehavior } from '../../hooks/useDialogBehavior'
import { cn } from '../../lib/cn'
import { EASE_APPLE, SPRING_LAYOUT } from '../../lib/motion'
import { useEntitlement } from '../../state/EntitlementContext'
import type { ServiceDefinition } from '../../types/domain'
import { Button } from '../ui/Button'
import { CARD_RADIUS } from './ServiceCard'
import { SERVICE_ACCENTS } from './serviceAccents'
import { SERVICE_ICONS } from './serviceIcons'

interface Props {
  service: ServiceDefinition
  onClose: () => void
  onPush: () => void
}

/** The card, grown to a sheet. Shares `layoutId`s with ServiceCard so the two morph into each other. */
export function ServiceExpanded({ service, onClose, onPush }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const { tier } = useEntitlement()
  const accent = SERVICE_ACCENTS[service.id]
  const Icon = SERVICE_ICONS[service.id]
  useDialogBehavior(onClose, panelRef)

  return (
    <>
      <motion.div
        aria-hidden
        className="fixed inset-0 z-50 bg-zinc-900/30 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.35 }}
        onClick={onClose}
      />
      <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-3 sm:p-6">
        <motion.div
          ref={panelRef}
          layoutId={`card-${service.id}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`title-${service.id}-expanded`}
          tabIndex={-1}
          transition={SPRING_LAYOUT}
          style={{ borderRadius: CARD_RADIUS }}
          className="pointer-events-auto relative max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto bg-white p-7 shadow-[0_40px_120px_-24px_rgba(0,0,0,0.45)] ring-1 ring-black/5 sm:max-h-[calc(100dvh-3rem)] sm:p-10"
        >
          <span aria-hidden className={cn('pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-gradient-to-br to-transparent opacity-80 blur-2xl', accent.glow)} />

          <button
            type="button"
            onClick={onClose}
            data-autofocus
            aria-label="Close details"
            className="absolute right-5 top-5 z-10 flex size-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>

          <motion.span layoutId={`icon-${service.id}`} className={cn('relative flex size-14 items-center justify-center', accent.tile)} style={{ borderRadius: 18 }}>
            <Icon className="size-7" aria-hidden />
          </motion.span>
          <motion.h3
            layoutId={`title-${service.id}`}
            id={`title-${service.id}-expanded`}
            className="relative mt-6 text-balance pr-10 text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-4xl"
          >
            {service.title}
          </motion.h3>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.18, duration: 0.55, ease: EASE_APPLE } }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            className="relative"
          >
            <p className="mt-4 text-pretty text-[17px] leading-relaxed text-zinc-600">{service.description}</p>

            <ul className="mt-7 grid gap-3 sm:grid-cols-2">
              {service.highlights.map((h) => (
                <li key={h} className="flex gap-3 text-[14px] leading-snug text-zinc-700">
                  <span className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', accent.tile)}>
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                  {h}
                </li>
              ))}
            </ul>

            <dl className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-zinc-200/70 ring-1 ring-zinc-200/70">
              {service.stats.map((s) => (
                <div key={s.label} className="bg-zinc-50 px-3 py-4 text-center sm:px-4">
                  <dt className="text-[11px] text-zinc-500">{s.label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums tracking-tight sm:text-xl">{s.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 flex items-start gap-3 rounded-2xl bg-terminal px-4 py-3.5">
              <Terminal className="mt-0.5 size-4 shrink-0 text-sky-300" aria-hidden />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-500">Try this prompt</p>
                <p className="mt-1 text-pretty font-mono text-[13px] leading-relaxed text-zinc-100">{service.samplePrompt}</p>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <Button size="lg" onClick={onPush}>
                Open in Sandbox
                <ArrowRight className="size-4" aria-hidden />
              </Button>
              <p className="text-sm text-zinc-500">
                {tier === 'pro' ? 'Unlimited generations on Pro.' : `Included free: ${FREE_DAILY_LIMIT} generations a day.`}
              </p>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </>
  )
}
