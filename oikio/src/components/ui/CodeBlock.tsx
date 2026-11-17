import { motion } from 'framer-motion'
import { tokenizeCode, tokenizeJson, type TokenKind } from '../../lib/highlight'
import { cn } from '../../lib/cn'

const COLORS: Record<TokenKind, string> = {
  key: 'text-sky-300',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  bool: 'text-violet-300',
  punct: 'text-zinc-500',
  comment: 'text-zinc-500 italic',
  keyword: 'text-rose-300',
  tag: 'text-sky-300',
  fn: 'text-amber-200',
  plain: 'text-zinc-200',
}

export function CodeBlock({
  code,
  language,
  flashLines,
  animateIn = false,
  className,
  label,
}: {
  code: string
  language: 'json' | 'tsx'
  /** Trimmed line texts to flash, used to show what a toggle just changed. */
  flashLines?: ReadonlySet<string>
  animateIn?: boolean
  className?: string
  label: string
}) {
  const lines = code.split('\n')
  const tokenize = language === 'json' ? tokenizeJson : tokenizeCode
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn('overflow-auto rounded-2xl bg-terminal py-3 font-mono text-[12.5px] leading-6', className)}
    >
      <div className="min-w-max">
        {lines.map((line, i) => {
          const flash = flashLines?.has(line.trim()) ?? false
          return (
            <motion.div
              key={`${i}-${flash ? line : ''}`}
              initial={animateIn ? { opacity: 0, x: -8 } : flash ? { backgroundColor: 'rgba(125,211,252,0.28)' } : false}
              animate={animateIn ? { opacity: 1, x: 0 } : { backgroundColor: 'rgba(125,211,252,0)' }}
              transition={animateIn ? { delay: Math.min(i * 0.025, 0.7), duration: 0.35 } : { duration: 1.1 }}
              className="flex px-4"
            >
              <span aria-hidden className="w-8 shrink-0 select-none pr-3 text-right text-zinc-600">
                {i + 1}
              </span>
              <span className="whitespace-pre">
                {tokenize(line).map((token, j) => (
                  <span key={j} className={COLORS[token.kind]}>
                    {token.text}
                  </span>
                ))}
              </span>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
