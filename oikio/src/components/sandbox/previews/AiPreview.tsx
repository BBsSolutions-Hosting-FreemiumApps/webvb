import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUp, BookOpen, ShieldCheck, Wrench } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { EASE_APPLE } from '../../../lib/motion'
import { useServices } from '../../../services/ServicesContext'
import type { AgentTrace, AiResult } from '../../../types/sandbox'

interface Message {
  id: number
  role: 'user' | 'agent'
  text: string
  trace?: AgentTrace[]
  /** True while the words are still being revealed. */
  streaming?: boolean
}

/** Reveals words one at a time. TODO: [Agent Instruction] drop this once `llm.chat` streams real tokens. */
function StreamedText({ text, onDone }: { text: string; onDone: () => void }) {
  const reduced = useReducedMotion()
  const words = useMemo(() => text.split(' '), [text])
  const [shown, setShown] = useState(reduced ? words.length : 0)
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    if (shown >= words.length) {
      doneRef.current()
      return
    }
    const id = window.setTimeout(() => setShown((n) => n + 1), 34)
    return () => window.clearTimeout(id)
  }, [shown, words.length])

  return <>{words.slice(0, shown).join(' ')}</>
}

function Orb({ active, className }: { active?: boolean; className?: string }) {
  return (
    <span className={cn('relative inline-flex size-9 shrink-0', className)} aria-hidden>
      {active && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/40" />}
      <span className="relative size-full rounded-full bg-[radial-gradient(circle_at_30%_28%,#d1fae5,#34d399_55%,#047857)] shadow-[inset_0_-3px_6px_rgba(0,0,0,0.18)]" />
    </span>
  )
}

export function AiPreview({ result }: { result: AiResult }) {
  const { agent } = result
  const { llm } = useServices()
  const [messages, setMessages] = useState<Message[]>(() => [{ id: 0, role: 'agent', text: agent.greeting }])
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const nextId = useRef(1)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages, thinking])

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim()
      if (!text || thinking) return
      setInput('')
      setMessages((m) => [...m, { id: nextId.current++, role: 'user', text }])
      setThinking(true)
      try {
        const reply = await llm.chat(agent, text)
        setMessages((m) => [...m, { id: nextId.current++, role: 'agent', text: reply.text, trace: reply.trace, streaming: true }])
      } catch {
        setMessages((m) => [...m, { id: nextId.current++, role: 'agent', text: 'Sorry, I lost my connection. Please try again.' }])
      } finally {
        setThinking(false)
      }
    },
    [agent, llm, thinking],
  )

  const finishStreaming = useCallback((id: number) => {
    setMessages((m) => m.map((msg) => (msg.id === id && msg.streaming ? { ...msg, streaming: false } : msg)))
  }, [])

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void send(input)
  }

  return (
    <div className="h-full overflow-y-auto bg-zinc-50 p-4 @2xl:p-5">
      <div className="grid gap-4 @2xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section className="flex h-[480px] min-w-0 flex-col overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-black/5 @2xl:h-[560px]">
          <header className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3">
            <Orb active={thinking} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight tracking-tight">{agent.name}</p>
              <p className="truncate text-xs text-zinc-500">{agent.role}</p>
            </div>
            <span className="flex items-center gap-1.5 text-xs text-zinc-500">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
              Online
            </span>
          </header>

          <div ref={scroller} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4" role="log" aria-label="Conversation with the agent">
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.4, ease: EASE_APPLE }}
                className={cn('flex max-w-[88%] flex-col gap-1.5', m.role === 'user' ? 'items-end self-end' : 'items-start self-start')}
              >
                <p
                  className={cn(
                    'rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed',
                    m.role === 'user' ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-zinc-100 text-ink',
                  )}
                >
                  {m.streaming ? <StreamedText text={m.text} onDone={() => finishStreaming(m.id)} /> : m.text}
                </p>
                {m.trace && !m.streaming && (
                  <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-wrap gap-1.5" aria-label="Tools the agent used">
                    {m.trace.map((t) => (
                      <li key={t.label} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-mono text-[10.5px] text-emerald-800 ring-1 ring-inset ring-emerald-100">
                        {t.label}
                        <span className="tabular-nums text-emerald-600">{t.ms} ms</span>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </motion.div>
            ))}
            {thinking && (
              <div className="flex items-center gap-1 self-start rounded-2xl rounded-bl-md bg-zinc-100 px-4 py-3.5" aria-label="Agent is typing">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="size-1.5 rounded-full bg-zinc-400"
                    animate={{ y: [0, -4, 0], opacity: [0.5, 1, 0.5] }}
                    transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-zinc-100 p-3">
            <div className="no-scrollbar mb-2.5 flex gap-1.5 overflow-x-auto">
              {agent.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={thinking}
                  onClick={() => void send(s)}
                  className="shrink-0 rounded-full bg-zinc-100 px-3 py-1.5 text-xs text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </div>
            <form onSubmit={onSubmit} className="flex items-center gap-2 rounded-full bg-zinc-100 py-1.5 pl-4 pr-1.5 focus-within:ring-2 focus-within:ring-azure/40">
              <label htmlFor="agent-input" className="sr-only">
                Message {agent.name}
              </label>
              <input
                id="agent-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Message ${agent.name}…`}
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-zinc-500"
              />
              <button
                type="submit"
                disabled={thinking || !input.trim()}
                aria-label="Send message"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-white transition-opacity disabled:opacity-30"
              >
                <ArrowUp className="size-4" aria-hidden />
              </button>
            </form>
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold tracking-tight">Blueprint</h4>
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-mono text-[11px] text-zinc-600">{agent.model}</span>
            </div>
            <p className="mt-2 text-pretty text-[13px] leading-relaxed text-zinc-600">{agent.summary}</p>
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
            <h4 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <Wrench className="size-4 text-emerald-600" aria-hidden /> Tools
            </h4>
            <ul className="mt-3 flex flex-col gap-3">
              {agent.tools.map((tool) => (
                <li key={tool.id}>
                  <p className="flex items-baseline justify-between gap-2 text-[13px] font-medium">
                    {tool.name}
                    <span className="font-mono text-[10.5px] font-normal text-zinc-500">{tool.id}</span>
                  </p>
                  <p className="text-xs text-zinc-500">{tool.detail}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
            <h4 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <BookOpen className="size-4 text-emerald-600" aria-hidden /> Knowledge
            </h4>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {agent.knowledge.map((k) => (
                <li key={k} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700">
                  {k}
                </li>
              ))}
            </ul>
            <h4 className="mt-5 flex items-center gap-2 text-sm font-semibold tracking-tight">
              <ShieldCheck className="size-4 text-emerald-600" aria-hidden /> Guardrails
            </h4>
            <ul className="mt-3 flex flex-col gap-2">
              {agent.guardrails.map((g) => (
                <li key={g} className="flex gap-2 text-xs leading-snug text-zinc-600">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                  {g}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
