import { motion } from 'framer-motion'
import type { ServiceId } from '../../types/domain'

const UPTIME_BARS = [14, 18, 16, 20, 15, 22, 19, 24, 17, 21, 26, 18, 23, 20, 27, 22, 19, 25, 21, 28, 24, 20, 26, 23, 29, 25, 22, 27, 24, 30, 26, 23, 28, 25, 31, 27]

function HostingVisual() {
  return (
    <div>
      <p className="text-5xl font-semibold tabular-nums tracking-[-0.04em] text-ink">
        38<span className="ml-1 text-xl font-medium tracking-normal text-zinc-500">ms</span>
      </p>
      <p className="mt-1 text-xs text-zinc-500">median first byte, across 26 regions</p>
      <div className="mt-5 flex h-8 items-end gap-[3px]" aria-hidden>
        {UPTIME_BARS.map((h, i) => (
          <motion.span
            key={i}
            className="w-full max-w-[7px] rounded-full bg-sky-400"
            style={{ height: h }}
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.07, ease: 'easeInOut' }}
          />
        ))}
      </div>
    </div>
  )
}

function EmailVisual() {
  const r = 26
  const c = 2 * Math.PI * r
  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 64 64" className="size-20 shrink-0 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke="#fde68a" strokeOpacity="0.5" strokeWidth="6" />
        <motion.circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          whileInView={{ strokeDashoffset: c * (1 - 0.984) }}
          viewport={{ once: true }}
          transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div>
        <p className="text-4xl font-semibold tabular-nums tracking-[-0.04em] text-ink">98.4%</p>
        <p className="mt-1 text-xs text-zinc-500">land in the inbox, not spam</p>
      </div>
    </div>
  )
}

function WebdesignVisual() {
  return (
    <div className="w-full max-w-[280px] rounded-2xl bg-white p-3 shadow-soft ring-1 ring-black/5" aria-hidden>
      <div className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-zinc-200" />
        <span className="size-1.5 rounded-full bg-zinc-200" />
        <span className="size-1.5 rounded-full bg-zinc-200" />
      </div>
      <motion.div
        className="mt-3 h-14 rounded-xl"
        animate={{ backgroundColor: ['#fecdd3', '#fde68a', '#bae6fd', '#bbf7d0', '#fecdd3'] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="aspect-square rounded-lg bg-zinc-100"
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ duration: 3, repeat: Infinity, delay: i * 0.5, ease: 'easeInOut' }}
          />
        ))}
      </div>
    </div>
  )
}

function AiVisual() {
  return (
    <div className="flex max-w-xs flex-col gap-2" aria-hidden>
      <p className="self-end rounded-2xl rounded-br-md bg-ink px-3.5 py-2 text-[13px] text-white">Where is my order?</p>
      <p className="self-start rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[13px] text-ink shadow-soft ring-1 ring-black/5">
        It ships today and arrives tomorrow.
      </p>
      <div className="flex items-center gap-1 self-start rounded-2xl bg-white px-3.5 py-3 shadow-soft ring-1 ring-black/5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-1.5 rounded-full bg-emerald-400"
            animate={{ y: [0, -4, 0], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1, repeat: Infinity, delay: i * 0.16 }}
          />
        ))}
      </div>
    </div>
  )
}

const VISUALS: Record<ServiceId, () => React.JSX.Element> = {
  hosting: HostingVisual,
  email: EmailVisual,
  webdesign: WebdesignVisual,
  ai: AiVisual,
}

export function ServiceVisual({ id }: { id: ServiceId }) {
  const Visual = VISUALS[id]
  return <Visual />
}
