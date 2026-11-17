import type { ReactNode } from 'react'
import { motion, useTransform, type MotionValue } from 'framer-motion'
import { Mail } from 'lucide-react'
import { cn } from '../../lib/cn'

interface DriftProps {
  /** Normalised pointer position, -0.5 to 0.5 (smoothed by the parent). */
  px: MotionValue<number>
  py: MotionValue<number>
  /** How far the chip travels with the pointer. Larger = closer to the viewer. */
  depth: number
  /** Seconds for one float cycle, and where in the cycle it starts. */
  period: number
  offset: number
  className?: string
  children: ReactNode
}

/** Pointer parallax on the outside, a slow anti-gravity bob on the inside. */
function Drift({ px, py, depth, period, offset, className, children }: DriftProps) {
  const x = useTransform(px, (v) => v * depth)
  const y = useTransform(py, (v) => v * depth)
  return (
    <motion.div style={{ x, y }} className={cn('absolute', className)}>
      <motion.div
        animate={{ y: [0, -12, 0], rotate: [-0.6, 0.6, -0.6] }}
        transition={{ duration: period, repeat: Infinity, ease: 'easeInOut', delay: -offset }}
        className="rounded-2xl border border-white/80 bg-white/70 text-left shadow-float ring-1 ring-black/[0.04] backdrop-blur-xl"
      >
        {children}
      </motion.div>
    </motion.div>
  )
}

export function FloatingChips({ px, py }: { px: MotionValue<number>; py: MotionValue<number> }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
      <Drift px={px} py={py} depth={46} period={7} offset={0} className="left-[3%] top-[17%] xl:left-[7%]">
        <div className="w-52 px-4 py-3.5">
          <p className="font-mono text-[11px] text-zinc-500">POST /v1/deployments</p>
          <p className="mt-2 flex items-center gap-2 text-sm font-medium text-ink">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/70" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            200 OK
            <span className="font-mono text-xs font-normal text-zinc-500">ams1 · 38 ms</span>
          </p>
        </div>
      </Drift>

      <Drift px={px} py={py} depth={-38} period={8.5} offset={2} className="right-[3%] top-[21%] xl:right-[7%]">
        <div className="flex w-60 items-start gap-3 px-4 py-3.5">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Mail className="size-4" />
          </span>
          <div>
            <p className="text-[11px] text-zinc-500">Subject line · 46.2% predicted opens</p>
            <p className="mt-1 text-sm font-medium leading-snug text-ink">Early access: Guji Natural is back</p>
          </div>
        </div>
      </Drift>

      <Drift px={px} py={py} depth={30} period={9} offset={4} className="bottom-[9%] left-[8%] xl:left-[13%]">
        <div className="w-44 p-3">
          <div className="flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-zinc-300" />
            <span className="size-1.5 rounded-full bg-zinc-300" />
            <span className="size-1.5 rounded-full bg-zinc-300" />
            <span className="ml-2 h-1.5 flex-1 rounded-full bg-zinc-200" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {['bg-rose-100', 'bg-sky-100', 'bg-amber-100'].map((c) => (
              <div key={c} className={cn('aspect-square rounded-lg', c)} />
            ))}
          </div>
          <div className="mt-2.5 h-1.5 w-2/3 rounded-full bg-zinc-200" />
        </div>
      </Drift>

      <Drift px={px} py={py} depth={-52} period={7.5} offset={1} className="bottom-[12%] right-[7%] xl:right-[12%]">
        <div className="flex w-56 items-start gap-2.5 px-3.5 py-3">
          <span className="mt-0.5 size-6 shrink-0 rounded-full bg-[radial-gradient(circle_at_30%_30%,#bbf7d0,#34d399_60%,#059669)]" />
          <div>
            <p className="text-[11px] font-medium text-zinc-500">Aria</p>
            <p className="mt-0.5 text-sm leading-snug text-ink">Your order ships today.</p>
          </div>
        </div>
      </Drift>
    </div>
  )
}
