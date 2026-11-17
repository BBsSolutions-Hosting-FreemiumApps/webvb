import { motion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { SPRING_SNAP } from '../../lib/motion'

export function Switch({
  checked,
  onChange,
  label,
  id,
  disabled,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  id?: string
  disabled?: boolean
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-300 disabled:opacity-50',
        checked ? 'justify-end bg-ink' : 'justify-start bg-zinc-300',
      )}
    >
      <motion.span layout transition={SPRING_SNAP} className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  )
}
