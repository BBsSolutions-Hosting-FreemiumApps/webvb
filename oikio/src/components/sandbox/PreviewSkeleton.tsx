import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useSandbox } from '../../state/SandboxContext'
import { PIPELINE_STAGES } from '../../types/sandbox'

/** A wireframe that assembles itself as the pipeline advances. `at` is the stage index that fills the block. */
function Block({ at, index, className, children }: { at: number; index: number; className?: string; children?: ReactNode }) {
  const live = index >= at
  return (
    <motion.div
      animate={{ opacity: live ? 1 : 0.4, scale: live ? 1 : 0.985 }}
      transition={{ type: 'spring', stiffness: 220, damping: 26 }}
      className={cn('relative overflow-hidden bg-zinc-100', className)}
    >
      {live && (
        <span className="absolute inset-0 animate-shimmer bg-[linear-gradient(100deg,transparent_30%,rgba(255,255,255,0.95)_50%,transparent_70%)] bg-[length:200%_100%]" />
      )}
      {children}
    </motion.div>
  )
}

export function PreviewSkeleton() {
  const { state } = useSandbox()
  const index = state.stage ? PIPELINE_STAGES.indexOf(state.stage) : 0
  const message = state.log[state.log.length - 1]?.message ?? 'Starting…'
  const service = state.runService ?? 'webdesign'

  return (
    <div className="relative h-full overflow-hidden bg-zinc-50/60 p-5" aria-hidden>
      {service === 'webdesign' && (
        <div className="mx-auto flex max-w-xl flex-col gap-4 pt-2">
          <Block at={0} index={index} className="h-9 rounded-xl" />
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-3 pt-4">
              <Block at={1} index={index} className="h-9 w-4/5 rounded-xl" />
              <Block at={1} index={index} className="h-4 w-full rounded-lg" />
              <Block at={1} index={index} className="h-4 w-2/3 rounded-lg" />
              <Block at={1} index={index} className="mt-2 h-9 w-28 rounded-full" />
            </div>
            <Block at={2} index={index} className="h-40 rounded-3xl" />
          </div>
          <div className="grid grid-cols-4 gap-3">
            {[2, 2, 3, 3].map((at, i) => (
              <Block key={i} at={at} index={index} className="aspect-[4/5] rounded-2xl" />
            ))}
          </div>
        </div>
      )}

      {service === 'hosting' && (
        <div className="mx-auto flex max-w-xl flex-col gap-4 pt-2">
          <Block at={0} index={index} className="h-14 rounded-2xl" />
          <div className="grid grid-cols-5 gap-4">
            <div className="col-span-3 flex flex-col gap-2 rounded-2xl bg-zinc-100/60 p-4">
              {[70, 45, 82, 58, 38, 66, 50, 74, 40].map((w, i) => (
                <Block key={i} at={Math.min(1 + Math.floor(i / 3), 3)} index={index} className="h-3 rounded-full" >
                  <span style={{ width: `${w}%` }} />
                </Block>
              ))}
            </div>
            <div className="col-span-2 flex flex-col gap-3">
              <Block at={2} index={index} className="h-20 rounded-2xl" />
              <Block at={2} index={index} className="h-28 rounded-2xl" />
              <Block at={3} index={index} className="h-16 rounded-2xl" />
            </div>
          </div>
        </div>
      )}

      {service === 'email' && (
        <div className="mx-auto flex max-w-md flex-col gap-4 pt-2">
          <Block at={0} index={index} className="h-10 rounded-xl" />
          <Block at={1} index={index} className="h-6 w-3/4 rounded-lg" />
          <Block at={2} index={index} className="h-52 rounded-2xl" />
          <div className="grid grid-cols-3 gap-3">
            <Block at={3} index={index} className="h-12 rounded-xl" />
            <Block at={3} index={index} className="h-12 rounded-xl" />
            <Block at={3} index={index} className="h-12 rounded-xl" />
          </div>
        </div>
      )}

      {service === 'ai' && (
        <div className="mx-auto flex max-w-md flex-col gap-4 pt-2">
          <div className="flex items-center gap-3">
            <Block at={0} index={index} className="size-10 rounded-full" />
            <Block at={0} index={index} className="h-4 w-40 rounded-lg" />
          </div>
          <Block at={1} index={index} className="h-14 w-3/4 rounded-2xl" />
          <Block at={2} index={index} className="ml-auto h-10 w-1/2 rounded-2xl" />
          <Block at={2} index={index} className="h-20 w-4/5 rounded-2xl" />
          <div className="grid grid-cols-3 gap-3 pt-2">
            <Block at={3} index={index} className="h-16 rounded-2xl" />
            <Block at={3} index={index} className="h-16 rounded-2xl" />
            <Block at={3} index={index} className="h-16 rounded-2xl" />
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-6 flex justify-center px-4">
        <div className="flex max-w-full items-center gap-2.5 rounded-full bg-ink/90 px-4 py-2.5 text-xs text-white shadow-float backdrop-blur">
          <LoaderCircle className="size-3.5 shrink-0 animate-spin text-sky-300" />
          <span className="truncate">{message}</span>
        </div>
      </div>
    </div>
  )
}
