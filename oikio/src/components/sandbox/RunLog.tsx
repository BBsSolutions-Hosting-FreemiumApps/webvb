import { AnimatePresence, motion } from 'framer-motion'
import { Check, LoaderCircle, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatSeconds } from '../../lib/format'
import { useSandbox } from '../../state/SandboxContext'
import { PIPELINE_STAGES, type PipelineStage } from '../../types/sandbox'

const LABELS: Record<PipelineStage, string> = {
  understand: 'Understand',
  plan: 'Plan',
  compose: 'Compose',
  compile: 'Compile',
  render: 'Render',
}

type RowState = 'pending' | 'active' | 'done' | 'failed'

/** The "terminal": five pipeline stages, each narrated by whatever the backend reports. */
export function RunLog() {
  const { state } = useSandbox()
  const { status, stage, log, error, result } = state

  const latest: Partial<Record<PipelineStage, string>> = {}
  for (const line of log) latest[line.stage] = line.message
  const activeIndex = stage ? PIPELINE_STAGES.indexOf(stage) : -1

  const rowState = (index: number): RowState => {
    if (status === 'done') return 'done'
    if (status === 'running') return index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'pending'
    if (status === 'error') return index < activeIndex ? 'done' : index === activeIndex ? 'failed' : 'pending'
    return latest[PIPELINE_STAGES[index]!] ? 'done' : 'pending'
  }

  const summary =
    status === 'running'
      ? 'Working'
      : status === 'error'
        ? 'Failed'
        : status === 'done' && result
          ? result.isExample
            ? 'Example'
            : `Done in ${formatSeconds(result.durationMs)}`
          : 'Idle'

  return (
    <div className="mt-auto min-h-0 border-t border-white/[0.08] pt-5">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">Run log</h3>
        <span
          role="status"
          aria-live="polite"
          className={cn(
            'rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums',
            status === 'running' && 'bg-sky-400/15 text-sky-300',
            status === 'done' && 'bg-emerald-400/15 text-emerald-300',
            status === 'error' && 'bg-rose-400/15 text-rose-300',
            status === 'idle' && 'bg-white/[0.07] text-zinc-400',
          )}
        >
          {summary}
        </span>
      </div>

      <ol className="mt-4 flex flex-col gap-2.5">
        {PIPELINE_STAGES.map((name, index) => {
          const s = rowState(index)
          const message = latest[name]
          return (
            <li key={name} className="flex items-center gap-3 text-[13px] leading-5">
              <span className="flex size-5 shrink-0 items-center justify-center">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={s}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                    className="flex"
                  >
                    {s === 'done' && (
                      <span className="flex size-[18px] items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300">
                        <Check className="size-3" strokeWidth={3} aria-hidden />
                      </span>
                    )}
                    {s === 'active' && <LoaderCircle className="size-[18px] animate-spin text-sky-300" aria-hidden />}
                    {s === 'failed' && (
                      <span className="flex size-[18px] items-center justify-center rounded-full bg-rose-400/20 text-rose-300">
                        <X className="size-3" strokeWidth={3} aria-hidden />
                      </span>
                    )}
                    {s === 'pending' && <span className="size-2 rounded-full bg-white/15" />}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className={cn('w-[5.5rem] shrink-0 font-medium', s === 'pending' ? 'text-zinc-600' : s === 'active' ? 'text-white' : 'text-zinc-300')}>
                {LABELS[name]}
              </span>
              <span className={cn('min-w-0 truncate font-mono text-xs', s === 'active' ? 'text-zinc-300' : 'text-zinc-500')}>
                {message ?? ''}
              </span>
            </li>
          )
        })}
      </ol>

      {status === 'error' && error && (
        <p className="mt-4 rounded-xl bg-rose-400/10 px-3 py-2.5 text-[13px] leading-snug text-rose-200">
          {error} Press Generate to try again.
        </p>
      )}
    </div>
  )
}
