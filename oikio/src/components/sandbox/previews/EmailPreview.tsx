import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, LoaderCircle, Lock, Monitor, Send, Smartphone, TriangleAlert } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { EASE_APPLE } from '../../../lib/motion'
import { useServices } from '../../../services/ServicesContext'
import { useUi } from '../../../state/UiContext'
import type { EmailResult, EmailTone } from '../../../types/sandbox'
import { CopyButton } from '../../ui/CopyButton'
import { Segmented } from '../../ui/Segmented'

type Device = 'desktop' | 'mobile'
type SendState = 'idle' | 'sending' | 'sent' | 'failed'

const TONES: { value: EmailTone; label: string }[] = [
  { value: 'warm', label: 'Warm' },
  { value: 'premium', label: 'Premium' },
  { value: 'direct', label: 'Direct' },
]

export function EmailPreview({ result }: { result: EmailResult }) {
  const { campaign } = result
  const { email } = useServices()
  const { openUpgrade } = useUi()
  const bestId = [...campaign.subjects].sort((a, b) => b.predictedOpenRate - a.predictedOpenRate)[0]?.id ?? 'a'
  const [subjectId, setSubjectId] = useState(bestId)
  const [tone, setTone] = useState<EmailTone>('warm')
  const [device, setDevice] = useState<Device>('desktop')
  const [sendState, setSendState] = useState<SendState>('idle')

  const subject = campaign.subjects.find((s) => s.id === subjectId) ?? campaign.subjects[0]!
  const copy = campaign.copy[tone]
  const maxRate = Math.max(...campaign.subjects.map((s) => s.predictedOpenRate))

  const sendTest = async () => {
    setSendState('sending')
    try {
      const { delivered } = await email.sendTest({ from: campaign.fromAddress, subject: subject.text })
      setSendState(delivered ? 'sent' : 'failed')
    } catch {
      setSendState('failed')
    }
    window.setTimeout(() => setSendState('idle'), 3200)
  }

  return (
    <div className="h-full overflow-y-auto bg-zinc-50 p-4 @2xl:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold tracking-tight">Campaign draft</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            {campaign.audience} · {campaign.sendWindow}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void sendTest()}
          disabled={sendState === 'sending'}
          className={cn(
            'inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors',
            sendState === 'sent'
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
              : sendState === 'failed'
                ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200'
                : 'bg-ink text-white hover:bg-zinc-700',
          )}
        >
          {sendState === 'sending' && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}
          {sendState === 'sent' && <Check className="size-3.5" aria-hidden />}
          {sendState === 'idle' && <Send className="size-3.5" aria-hidden />}
          {sendState === 'failed' && <TriangleAlert className="size-3.5" aria-hidden />}
          {sendState === 'idle' && 'Send me a test'}
          {sendState === 'sending' && 'Sending…'}
          {sendState === 'sent' && 'Delivered (simulated)'}
          {sendState === 'failed' && 'Could not send'}
        </button>
      </div>

      <div className="mt-4 grid gap-4 @2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-black/5">
            <h4 className="px-1 pb-2 text-xs font-medium uppercase tracking-[0.12em] text-zinc-500">Subject line</h4>
            <div role="radiogroup" aria-label="Subject line" className="flex flex-col gap-1.5">
              {campaign.subjects.map((s) => {
                const checked = s.id === subjectId
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => setSubjectId(s.id)}
                    className={cn(
                      'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                      checked ? 'bg-zinc-100' : 'hover:bg-zinc-50',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded-full ring-1 ring-inset',
                        checked ? 'bg-ink ring-ink' : 'ring-zinc-300',
                      )}
                    >
                      {checked && <span className="size-1.5 rounded-full bg-white" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium leading-snug">{s.text}</span>
                      <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-zinc-200/80">
                        <motion.span
                          className="block h-full rounded-full bg-amber-400"
                          initial={{ width: 0 }}
                          animate={{ width: `${(s.predictedOpenRate / (maxRate * 1.15)) * 100}%` }}
                          transition={{ duration: 0.9, ease: EASE_APPLE }}
                        />
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold tabular-nums">{s.predictedOpenRate.toFixed(1)}%</span>
                      <span className="block text-[10px] text-zinc-500">predicted opens</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented<EmailTone> value={tone} onChange={setTone} options={TONES} label="Tone of voice" layoutId="email-tone" size="sm" />
            <Segmented<Device>
              value={device}
              onChange={setDevice}
              label="Preview width"
              layoutId="email-device"
              size="sm"
              iconOnly
              options={[
                { value: 'desktop', label: 'Desktop', icon: <Monitor className="size-3.5" aria-hidden /> },
                { value: 'mobile', label: 'Phone', icon: <Smartphone className="size-3.5" aria-hidden /> },
              ]}
            />
          </div>

          <div
            className="mx-auto w-full transition-[max-width] duration-700 ease-apple"
            style={{ maxWidth: device === 'desktop' ? '100%' : '340px' }}
          >
            <article className="overflow-hidden rounded-2xl bg-white shadow-float ring-1 ring-black/5">
              <header className="flex items-start gap-3 border-b border-zinc-100 px-4 py-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-semibold text-amber-800">
                  {campaign.brand.charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px]">
                    <span className="font-semibold">{campaign.fromName}</span>{' '}
                    <span className="text-zinc-500">&lt;{campaign.fromAddress}&gt;</span>
                  </p>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.p
                      key={subject.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                      className="mt-0.5 truncate text-[13px] font-medium"
                    >
                      {subject.text}
                    </motion.p>
                  </AnimatePresence>
                  <p className="truncate text-xs text-zinc-500">{campaign.preheader}</p>
                </div>
              </header>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={tone}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: EASE_APPLE }}
                  className={cn('mx-auto px-6 py-8 text-center', device === 'mobile' && 'px-5')}
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">{campaign.brand}</p>
                  <h5 className={cn('mt-5 text-balance font-semibold leading-tight tracking-[-0.02em]', device === 'mobile' ? 'text-2xl' : 'text-3xl')}>
                    {copy.headline}
                  </h5>
                  {copy.paragraphs.map((p) => (
                    <p key={p} className="mx-auto mt-4 max-w-sm text-pretty text-[13px] leading-relaxed text-zinc-600">
                      {p}
                    </p>
                  ))}
                  <span className="mt-6 inline-flex h-10 items-center rounded-full bg-ink px-6 text-[13px] font-medium text-white">
                    {copy.cta}
                  </span>
                  <p className="mt-8 text-[11px] text-zinc-400">You are receiving this because you bought from {campaign.brand}. Unsubscribe.</p>
                </motion.div>
              </AnimatePresence>
            </article>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold tracking-tight">Deliverability</h4>
                <p className="mt-0.5 text-xs text-zinc-500">Checked against {campaign.fromAddress.split('@')[1]}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-semibold tabular-nums leading-none tracking-tight">{campaign.spamScore.toFixed(1)}</p>
                <p className="mt-1 text-[10px] text-zinc-500">spam score, of 10</p>
              </div>
            </div>
            <ul className="mt-4 flex flex-col gap-3">
              {campaign.checks.map((check, i) => (
                <motion.li
                  key={check.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 + i * 0.12, duration: 0.45, ease: EASE_APPLE }}
                  className="flex items-start gap-3"
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
                      check.status === 'pass' ? 'bg-emerald-500 text-white' : 'bg-amber-100 text-amber-700',
                    )}
                  >
                    {check.status === 'pass' ? <Check className="size-3" strokeWidth={3} aria-hidden /> : <TriangleAlert className="size-3" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-tight">
                      {check.label}
                      <span className="sr-only">{check.status === 'pass' ? ' passed' : ' needs attention'}</span>
                    </p>
                    <p className="text-xs leading-snug text-zinc-500">{check.detail}</p>
                  </div>
                  {check.status === 'warn' && (
                    <button
                      type="button"
                      onClick={() => openUpgrade('feature')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white hover:bg-zinc-700"
                    >
                      <Lock className="size-2.5" aria-hidden />
                      Pro
                    </button>
                  )}
                </motion.li>
              ))}
            </ul>
          </section>

          <section className="min-w-0 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
            <h4 className="text-sm font-semibold tracking-tight">DNS records to publish</h4>
            <ul className="mt-3 flex flex-col gap-2">
              {campaign.dns.map((record) => (
                <li key={record.name} className="rounded-xl bg-zinc-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs">
                      <span className="rounded-md bg-white px-1.5 py-0.5 font-mono font-medium ring-1 ring-inset ring-zinc-200">{record.type}</span>
                      <span className="font-medium text-zinc-700">{record.note}</span>
                    </span>
                    <CopyButton text={record.value} tone="light" label={`Copy ${record.note ?? record.type} record`} showLabel={false} className="size-7 justify-center px-0" />
                  </div>
                  <p className="mt-2 break-all font-mono text-[11px] leading-snug text-zinc-500">{record.name}</p>
                  <p className="mt-1 break-all font-mono text-[11px] leading-snug text-zinc-700">{record.value}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {sendState === 'sent' ? 'Test email delivered (simulated).' : ''}
      </p>
    </div>
  )
}
