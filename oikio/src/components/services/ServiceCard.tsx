import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { cn } from '../../lib/cn'
import type { ServiceDefinition } from '../../types/domain'
import { SERVICE_ACCENTS } from './serviceAccents'
import { SERVICE_ICONS } from './serviceIcons'
import { ServiceVisual } from './serviceVisuals'

export const CARD_RADIUS = 28

export function ServiceCard({ service, onOpen, className }: { service: ServiceDefinition; onOpen: () => void; className?: string }) {
  const accent = SERVICE_ACCENTS[service.id]
  const Icon = SERVICE_ICONS[service.id]
  return (
    <motion.button
      type="button"
      layoutId={`card-${service.id}`}
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`${service.title}. ${service.tagline} Open details.`}
      style={{ borderRadius: CARD_RADIUS }}
      className={cn(
        'group relative flex min-h-[340px] flex-col overflow-hidden bg-zinc-50 p-7 text-left ring-1 ring-black/[0.05] transition-[translate,box-shadow] duration-500 ease-apple hover:-translate-y-1 hover:shadow-float sm:p-8',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn('pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-gradient-to-br to-transparent opacity-80 blur-2xl', accent.glow)}
      />
      <motion.span layoutId={`icon-${service.id}`} className={cn('relative flex size-12 items-center justify-center rounded-2xl', accent.tile)} style={{ borderRadius: 16 }}>
        <Icon className="size-6" aria-hidden />
      </motion.span>
      <motion.h3 layoutId={`title-${service.id}`} className="relative mt-6 text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink">
        {service.title}
      </motion.h3>
      <p className="relative mt-2 max-w-sm text-[15px] leading-relaxed text-zinc-600">{service.tagline}</p>
      <div className="relative mt-auto pt-8">
        <ServiceVisual id={service.id} />
      </div>
      <span
        aria-hidden
        className="absolute right-6 top-6 flex size-8 items-center justify-center rounded-full bg-white text-zinc-600 shadow-soft ring-1 ring-black/5 transition-transform duration-500 ease-apple group-hover:rotate-90"
      >
        <Plus className="size-4" />
      </span>
    </motion.button>
  )
}
