import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, Sparkles, Square } from 'lucide-react'
import { PROMPT_SUGGESTIONS, SERVICES, SERVICE_BY_ID } from '../../config/services'
import { cn } from '../../lib/cn'
import { EASE_APPLE } from '../../lib/motion'
import { useEntitlement } from '../../state/EntitlementContext'
import { useSandbox } from '../../state/SandboxContext'
import { useUi } from '../../state/UiContext'
import type { SandboxMode } from '../../types/sandbox'
import { SERVICE_ICONS } from '../services/serviceIcons'
import { Button } from '../ui/Button'
import { Kbd } from '../ui/Kbd'
import { Segmented, type SegmentedOption } from '../ui/Segmented'
import { QuotaMeter } from '../upgrade/QuotaMeter'
import { RunLog } from './RunLog'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

const MODE_OPTIONS: SegmentedOption<SandboxMode>[] = [
  { value: 'auto', label: 'Auto', icon: <Sparkles className="size-3.5" aria-hidden /> },
  ...SERVICES.map((s) => {
    const Icon = SERVICE_ICONS[s.id]
    return { value: s.id as SandboxMode, label: s.modeLabel, icon: <Icon className="size-3.5" aria-hidden /> }
  }),
]

export function PromptPanel() {
  const { state, resolvedService, setPrompt, setMode, run, cancel } = useSandbox()
  const { canGenerate } = useEntitlement()
  const { openUpgrade } = useUi()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [pulse, setPulse] = useState(false)
  const running = state.status === 'running'
  const hasPrompt = state.prompt.trim().length > 0

  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`
  }, [state.prompt])

  // "Open in Sandbox" from a service card: draw the eye to the prompt box.
  useEffect(() => {
    if (state.focusToken === 0) return
    setPulse(true)
    const id = window.setTimeout(() => setPulse(false), 1600)
    return () => window.clearTimeout(id)
  }, [state.focusToken])

  const submit = () => {
    if (running) return
    if (!canGenerate) openUpgrade('limit')
    else void run()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-5 bg-terminal p-5 text-zinc-100 sm:p-6">
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <Segmented
          value={state.mode}
          onChange={setMode}
          options={MODE_OPTIONS}
          label="What should Oikio build?"
          layoutId="mode-thumb"
          variant="dark"
          size="sm"
        />
      </div>

      <div
        className={cn(
          'rounded-2xl bg-terminal-raised p-4 ring-1 transition-shadow duration-500',
          pulse ? 'ring-2 ring-sky-300/80 shadow-[0_0_0_6px_rgba(125,211,252,0.12)]' : 'ring-white/10 focus-within:ring-white/30',
        )}
      >
        <label htmlFor="sandbox-prompt" className="sr-only">
          Describe what you want Oikio to build
        </label>
        <div className="flex items-start gap-3">
          <span aria-hidden className="select-none pt-px font-mono text-[15px] leading-6 text-sky-300">
            ❯
          </span>
          <textarea
            id="sandbox-prompt"
            ref={textareaRef}
            value={state.prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={onKeyDown}
            readOnly={running}
            rows={3}
            maxLength={280}
            spellCheck={false}
            placeholder="Describe a webshop, a hosting setup, an email campaign or an AI agent…"
            className="min-h-[4.5rem] w-full resize-none bg-transparent font-mono text-[15px] leading-6 text-zinc-50 placeholder:text-zinc-500"
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
          <div className="min-w-0 text-xs text-zinc-400">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`${state.mode}-${resolvedService}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_APPLE }}
                className="flex items-center gap-1.5 truncate"
              >
                <span className="text-zinc-500">{state.mode === 'auto' ? 'Detected' : 'Pinned'}</span>
                <span className="truncate font-medium text-zinc-200">{SERVICE_BY_ID[resolvedService].title}</span>
              </motion.span>
            </AnimatePresence>
          </div>
          <span className="shrink-0 tabular-nums text-xs text-zinc-500" aria-hidden>
            {state.prompt.length}/280
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Example prompts">
        {PROMPT_SUGGESTIONS.map((s) => (
          <button
            key={s.label}
            type="button"
            disabled={running}
            onClick={() => {
              setPrompt(s.prompt)
              setMode('auto')
            }}
            className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[12.5px] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white disabled:opacity-40"
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {running ? (
          <Button variant="darkGhost" size="md" onClick={cancel} className="ring-1 ring-inset ring-white/15">
            <Square className="size-3 fill-current" aria-hidden />
            Stop
            <span className="hidden lg:inline-flex">
              <Kbd>Esc</Kbd>
            </span>
          </Button>
        ) : canGenerate ? (
          <Button variant="light" size="md" disabled={!hasPrompt} onClick={submit}>
            Generate
            <ArrowUp className="size-4" aria-hidden />
            <span className="hidden lg:inline-flex">
              <Kbd tone="light">{isMac ? '⌘' : 'Ctrl'} ↵</Kbd>
            </span>
          </Button>
        ) : (
          <Button variant="light" size="md" onClick={() => openUpgrade('limit')}>
            Upgrade to continue
          </Button>
        )}
        <QuotaMeter tone="dark" />
      </div>

      <RunLog />
    </div>
  )
}
