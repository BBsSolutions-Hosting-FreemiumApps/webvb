import { motion } from 'framer-motion'
import { cn } from '../../lib/cn'

/**
 * A server rack that floats. Its shadow shrinks as it rises, which is what sells the lift.
 * Decorative: hidden from assistive tech.
 */
export function AntiGravityRack({ className }: { className?: string }) {
  const bob = { duration: 6, repeat: Infinity, ease: 'easeInOut' as const }
  return (
    <div aria-hidden className={cn('relative mx-auto flex h-72 w-64 items-center justify-center', className)}>
      <div className="absolute inset-x-6 top-10 h-40 rounded-full bg-sky-400/25 blur-3xl" />
      <motion.div
        className="absolute size-64 rounded-full border border-white/10"
        animate={{ rotate: 360 }}
        transition={{ duration: 46, repeat: Infinity, ease: 'linear' }}
      >
        <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-sky-300 shadow-[0_0_12px_2px_rgba(125,211,252,0.8)]" />
      </motion.div>
      <motion.div
        className="absolute size-44 rounded-full border border-dashed border-white/10"
        animate={{ rotate: -360 }}
        transition={{ duration: 32, repeat: Infinity, ease: 'linear' }}
      >
        <span className="absolute -bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-amber-200" />
      </motion.div>

      <motion.div animate={{ y: [0, -16, 0] }} transition={bob} className="relative z-10 flex w-40 flex-col gap-1.5">
        {[0, 1, 2, 3].map((unit) => (
          <div
            key={unit}
            className="flex h-11 items-center justify-between rounded-xl bg-gradient-to-b from-zinc-700 to-zinc-800 px-3 shadow-[0_6px_14px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10"
          >
            <div className="flex flex-col gap-[3px]">
              {[0, 1, 2].map((v) => (
                <span key={v} className="h-[2px] w-12 rounded-full bg-black/40" />
              ))}
            </div>
            <div className="flex gap-1.5">
              <motion.span
                className="size-1.5 rounded-full bg-emerald-400"
                animate={{ opacity: [1, 0.25, 1] }}
                transition={{ duration: 1.6, repeat: Infinity, delay: unit * 0.3 }}
              />
              <span className="size-1.5 rounded-full bg-sky-300" />
            </div>
          </div>
        ))}
      </motion.div>

      <motion.div
        className="absolute bottom-3 h-3.5 w-36 rounded-full bg-black/70 blur-md"
        animate={{ scaleX: [1, 0.74, 1], opacity: [0.7, 0.32, 0.7] }}
        transition={bob}
      />
    </div>
  )
}
