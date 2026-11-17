import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { SPRING_SNAP } from '../../lib/motion'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
  disabled?: boolean
}

interface SegmentedProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: SegmentedOption<T>[]
  /** Accessible name of the group. */
  label: string
  /** Unique per instance: shared-layout id for the sliding thumb. */
  layoutId: string
  variant?: 'light' | 'dark'
  size?: 'sm' | 'md'
  className?: string
  /** Show only the icons (the text stays as the accessible name). */
  iconOnly?: boolean
}

const TRACK = { light: 'bg-zinc-100', dark: 'bg-white/[0.07]' } as const
const THUMB = { light: 'bg-white shadow-soft ring-1 ring-black/5', dark: 'bg-white/[0.16] ring-1 ring-white/10' } as const
const ACTIVE = { light: 'text-ink', dark: 'text-white' } as const
const IDLE = { light: 'text-zinc-500 hover:text-ink', dark: 'text-zinc-400 hover:text-zinc-100' } as const

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  layoutId,
  variant = 'light',
  size = 'md',
  className,
  iconOnly = false,
}: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0)
    const current = enabled.indexOf(options.findIndex((o) => o.value === value))
    let next = current
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % enabled.length
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current - 1 + enabled.length) % enabled.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = enabled.length - 1
    const index = enabled[next]!
    onChange(options[index]!.value)
    refs.current[index]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('inline-flex items-center gap-0.5 rounded-full p-0.5', TRACK[variant], className)}
    >
      {options.map((option, i) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.label}
            disabled={option.disabled}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex items-center justify-center gap-1.5 rounded-full font-medium tracking-tight transition-colors duration-200 disabled:opacity-40',
              size === 'sm' ? (iconOnly ? 'h-7 px-2.5' : 'h-7 px-3 text-[12.5px]') : 'h-9 px-4 text-[13px]',
              checked ? ACTIVE[variant] : IDLE[variant],
            )}
          >
            {checked && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAP}
                className={cn('absolute inset-0 rounded-full', THUMB[variant])}
              />
            )}
            {option.icon && <span className="relative z-10 flex shrink-0">{option.icon}</span>}
            <span className={cn('relative z-10', iconOnly && option.icon ? 'sr-only' : undefined)}>
              {option.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
