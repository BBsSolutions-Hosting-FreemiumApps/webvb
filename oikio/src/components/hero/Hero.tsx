import { motion, useMotionValue, useSpring } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import type { PointerEvent } from 'react'
import { EASE_APPLE } from '../../lib/motion'
import { scrollToId } from '../../lib/scroll'
import { FREE_DAILY_LIMIT } from '../../config/plans'
import { Aurora } from '../layout/Aurora'
import { Button } from '../ui/Button'
import { FloatingChips } from './FloatingChips'

/** One word at a time, rising out of a mask. */
function Words({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  return (
    <span className={className}>
      {text.split(' ').map((word, i) => (
        <span key={`${word}-${i}`}>
          <span className="-mb-[0.14em] inline-block overflow-hidden pb-[0.14em] align-bottom">
            <motion.span
              className="inline-block"
              initial={{ y: '108%' }}
              animate={{ y: 0 }}
              transition={{ duration: 1, ease: EASE_APPLE, delay: delay + i * 0.08 }}
            >
              {word}
            </motion.span>
          </span>{' '}
        </span>
      ))}
    </span>
  )
}

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.9, ease: EASE_APPLE, delay },
})

export function Hero() {
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const px = useSpring(mx, { stiffness: 70, damping: 18 })
  const py = useSpring(my, { stiffness: 70, damping: 18 })

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    mx.set((event.clientX - rect.left) / rect.width - 0.5)
    my.set((event.clientY - rect.top) / rect.height - 0.5)
  }

  const startTrying = () => {
    scrollToId('sandbox')
    window.setTimeout(() => document.getElementById('sandbox-prompt')?.focus({ preventScroll: true }), 700)
  }

  return (
    <section
      id="top"
      onPointerMove={onPointerMove}
      className="relative isolate overflow-hidden bg-white pb-28 pt-36 sm:pb-36 sm:pt-44"
    >
      <Aurora />
      <FloatingChips px={px} py={py} />

      <div className="mx-auto w-full max-w-7xl px-5 text-center sm:px-8">
        <motion.p
          {...rise(0.05)}
          className="mx-auto inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-white/70 py-1.5 pl-2.5 pr-4 text-[13px] font-medium text-zinc-600 shadow-soft backdrop-blur"
        >
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-sky-400/70" />
            <span className="relative inline-flex size-2 rounded-full bg-sky-500" />
          </span>
          Open freemium. {FREE_DAILY_LIMIT} free generations a day.
        </motion.p>

        <h1 className="mt-8 text-balance text-[clamp(2.9rem,8.4vw,6.5rem)] font-semibold leading-[0.98] tracking-[-0.05em] text-ink">
          <Words text="Oikio:" delay={0.1} className="block text-zinc-500" />
          <Words text="The Infinite Sandbox." delay={0.28} className="block" />
        </h1>

        <motion.p
          {...rise(0.7)}
          className="mx-auto mt-8 max-w-2xl text-pretty text-lg leading-relaxed text-zinc-600 sm:text-xl"
        >
          Describe what you need. Oikio designs the site, sets up the hosting, drafts the emails and builds the agent,
          all in one place, all in seconds.
        </motion.p>

        <motion.div {...rise(0.85)} className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="lg" onClick={startTrying} className="w-full sm:w-auto">
            Try the freemium engine
            <ArrowRight className="size-4" aria-hidden />
          </Button>
          <Button size="lg" variant="ghost" onClick={() => scrollToId('services')} className="w-full sm:w-auto">
            Explore the services
          </Button>
        </motion.div>

        <motion.p {...rise(1)} className="mt-6 text-sm text-zinc-500">
          No card. No setup. Nothing to install.
        </motion.p>
      </div>
    </section>
  )
}
