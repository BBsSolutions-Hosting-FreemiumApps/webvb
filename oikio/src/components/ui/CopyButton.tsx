import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy } from 'lucide-react'
import { useCopy } from '../../hooks/useCopy'
import { cn } from '../../lib/cn'

export function CopyButton({
  text,
  label = 'Copy',
  tone = 'dark',
  className,
  showLabel = true,
}: {
  text: string
  label?: string
  tone?: 'dark' | 'light'
  className?: string
  showLabel?: boolean
}) {
  const { copied, copy } = useCopy()
  return (
    <button
      type="button"
      onClick={() => void copy(text)}
      aria-label={copied ? 'Copied' : label}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors',
        tone === 'dark'
          ? 'bg-white/[0.08] text-zinc-300 hover:bg-white/15 hover:text-white'
          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-ink',
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={copied ? 'ok' : 'copy'}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.15 }}
          className="flex"
        >
          {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
        </motion.span>
      </AnimatePresence>
      {showLabel && <span aria-hidden>{copied ? 'Copied' : label}</span>}
    </button>
  )
}
