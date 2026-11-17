import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Lock, RotateCw, TriangleAlert } from 'lucide-react'
import { cn } from '../../lib/cn'
import { EASE_APPLE } from '../../lib/motion'
import { previewUrl } from '../../lib/previewUrl'
import { useSandbox } from '../../state/SandboxContext'
import { PreviewSkeleton } from './PreviewSkeleton'
import { ResultPreview } from './ResultPreview'

export function PreviewPane() {
  const { state, run, cancel } = useSandbox()
  const { status, result } = state

  // Escape stops a run in flight.
  useEffect(() => {
    if (status !== 'running') return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancel()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [status, cancel])

  return (
    <div className="@container flex h-[640px] min-w-0 flex-col bg-white lg:h-auto">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-zinc-100 px-4">
        <div className="flex items-center gap-1 text-zinc-300" aria-hidden>
          <ChevronLeft className="size-4" />
          <ChevronRight className="size-4" />
        </div>
        <div className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-full bg-zinc-100 px-3 text-xs text-zinc-500">
          <Lock className="size-3 shrink-0" aria-hidden />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={status === 'running' ? 'building' : (result?.id ?? 'none')}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="truncate font-mono"
            >
              {status === 'running' ? 'building…' : previewUrl(result)}
            </motion.span>
          </AnimatePresence>
        </div>
        {result?.isExample && status !== 'running' ? (
          <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-100">
            Example
          </span>
        ) : (
          <RotateCw
            className={cn('size-3.5 shrink-0 text-zinc-400', status === 'running' && 'animate-spin text-sky-500')}
            aria-hidden
          />
        )}
      </div>

      <div className="relative min-h-0 flex-1">
        <AnimatePresence mode="wait" initial={false}>
          {status === 'running' ? (
            <motion.div
              key="running"
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <PreviewSkeleton />
            </motion.div>
          ) : status === 'error' || !result ? (
            <motion.div
              key="empty"
              className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500">
                <TriangleAlert className="size-5" aria-hidden />
              </span>
              <p className="max-w-xs text-sm leading-relaxed text-zinc-600">
                {status === 'error' ? 'That run did not finish.' : 'Nothing to preview yet.'} Write a request on the
                left and press Generate.
              </p>
              {status === 'error' && (
                <button type="button" onClick={() => void run()} className="text-sm font-medium text-azure hover:underline">
                  Try again
                </button>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={result.id}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 0.985, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: EASE_APPLE }}
            >
              <ResultPreview result={result} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
