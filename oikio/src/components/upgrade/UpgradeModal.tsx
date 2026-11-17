import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Info, LoaderCircle, X } from 'lucide-react'
import { FREE_DAILY_LIMIT, PLANS } from '../../config/plans'
import { useDialogBehavior } from '../../hooks/useDialogBehavior'
import { cn } from '../../lib/cn'
import { formatMoney } from '../../lib/format'
import { EASE_APPLE, SPRING } from '../../lib/motion'
import { useServices } from '../../services/ServicesContext'
import { useEntitlement } from '../../state/EntitlementContext'
import { useUi, type UpgradeReason } from '../../state/UiContext'
import type { BillingInterval } from '../../types/domain'
import { Button } from '../ui/Button'
import { Segmented } from '../ui/Segmented'
import { AntiGravityRack } from './AntiGravityRack'

const PRO_FEATURES: { title: string; detail: string }[] = [
  { title: 'Unlimited sandbox generations', detail: `Instead of ${FREE_DAILY_LIMIT} a day.` },
  { title: 'Dedicated anti-gravity server power', detail: '16 vCPU and 64 GB that nobody else shares.' },
  { title: 'Dedicated sending IPs with warm-up', detail: 'Your reputation, not a shared one.' },
  { title: 'Custom domains and priority queue', detail: 'Your brand, and results first.' },
]

const REASON_COPY: Record<UpgradeReason, string | null> = {
  manual: null,
  limit: `You have used today's ${FREE_DAILY_LIMIT} free generations. They return tomorrow, or go unlimited with Pro.`,
  feature: 'That setting is part of Pro.',
}

function Dialog() {
  const { upgradeReason, closeUpgrade } = useUi()
  const { tier, upgrade, downgrade } = useEntitlement()
  const { billing } = useServices()
  const panelRef = useRef<HTMLDivElement>(null)
  const [interval, setInterval] = useState<BillingInterval>('yearly')
  const [status, setStatus] = useState<'idle' | 'processing' | 'failed'>('idle')
  const [justUpgraded, setJustUpgraded] = useState(false)
  useDialogBehavior(closeUpgrade, panelRef)

  const pro = PLANS.pro
  const price = interval === 'yearly' ? pro.priceYearlyPerMonth : pro.priceMonthly
  const reason = REASON_COPY[upgradeReason]

  const checkout = async () => {
    setStatus('processing')
    try {
      const result = await billing.createCheckout({ plan: 'pro', interval })
      if (result.status === 'succeeded') {
        upgrade()
        setJustUpgraded(true)
        setStatus('idle')
      } else {
        setStatus('failed')
      }
    } catch {
      setStatus('failed')
    }
  }

  return (
    <>
      <motion.div
        aria-hidden
        className="fixed inset-0 z-[60] bg-zinc-900/40 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        onClick={closeUpgrade}
      />
      <div className="pointer-events-none fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6">
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="upgrade-title"
          tabIndex={-1}
          initial={{ opacity: 0, y: 48, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 32, scale: 0.98 }}
          transition={SPRING}
          className="pointer-events-auto relative grid max-h-[100dvh] w-full max-w-4xl overflow-y-auto rounded-t-[28px] bg-white shadow-[0_40px_140px_-24px_rgba(0,0,0,0.5)] sm:max-h-[calc(100dvh-3rem)] sm:rounded-[28px] md:grid-cols-[5fr_6fr]"
        >
          <button
            type="button"
            onClick={closeUpgrade}
            data-autofocus
            aria-label="Close"
            className="absolute right-4 top-4 z-20 flex size-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-ink md:bg-white/10 md:text-white md:hover:bg-white/20 md:hover:text-white"
          >
            <X className="size-4" aria-hidden />
          </button>

          {/* Left: the anti-gravity pitch */}
          <div className="relative hidden overflow-hidden bg-[#0b0b0d] p-8 text-white md:flex md:flex-col">
            <div
              aria-hidden
              className="absolute inset-0 opacity-70"
              style={{ background: 'radial-gradient(60% 45% at 50% 38%, rgba(56,189,248,0.22), transparent 70%), radial-gradient(40% 30% at 85% 90%, rgba(251,191,36,0.12), transparent 70%)' }}
            />
            <p className="relative text-[13px] font-medium uppercase tracking-[0.14em] text-sky-200">Oikio Pro</p>
            <h3 className="relative mt-3 max-w-[16rem] text-balance text-2xl font-semibold leading-tight tracking-[-0.02em]">
              Dedicated <span className="whitespace-nowrap">anti-gravity</span> server power
            </h3>
            <AntiGravityRack className="relative my-auto" />
            <dl className="relative grid grid-cols-3 gap-2 text-center">
              {[
                ['16', 'vCPU'],
                ['64 GB', 'memory'],
                ['0', 'neighbours'],
              ].map(([value, label]) => (
                <div key={label} className="rounded-2xl bg-white/[0.06] px-2 py-3 ring-1 ring-inset ring-white/10">
                  <dd className="text-lg font-semibold tabular-nums tracking-tight">{value}</dd>
                  <dt className="text-[11px] text-zinc-400">{label}</dt>
                </div>
              ))}
            </dl>
          </div>

          {/* Right: plan details */}
          <div className="relative flex min-w-0 flex-col p-7 pt-14 sm:p-10 md:pt-10">
            <AnimatePresence mode="wait" initial={false}>
              {tier === 'pro' ? (
                <motion.div
                  key="pro"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.4, ease: EASE_APPLE }}
                  className="flex flex-1 flex-col"
                >
                  <motion.span
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}
                    className="flex size-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_10px_30px_-8px_rgba(16,185,129,0.6)]"
                  >
                    <Check className="size-7" strokeWidth={3} aria-hidden />
                  </motion.span>
                  <h2 id="upgrade-title" className="mt-6 text-balance text-4xl font-semibold leading-tight tracking-[-0.03em]">
                    {justUpgraded ? 'Welcome to Pro.' : 'You are on Pro.'}
                  </h2>
                  <p className="mt-3 text-pretty text-[15px] leading-relaxed text-zinc-600">
                    Generations are unlimited and anti-gravity compute is available in every hosting setup.
                  </p>
                  <ul className="mt-6 flex flex-col gap-3">
                    {PRO_FEATURES.map((f) => (
                      <li key={f.title} className="flex items-center gap-3 text-sm text-zinc-700">
                        <Check className="size-4 shrink-0 text-emerald-600" strokeWidth={3} aria-hidden />
                        {f.title}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto flex flex-col gap-3 pt-8 sm:flex-row sm:items-center">
                    <Button size="lg" onClick={closeUpgrade}>
                      Back to the sandbox
                    </Button>
                    <Button
                      size="lg"
                      variant="ghost"
                      onClick={() => {
                        downgrade()
                        setJustUpgraded(false)
                      }}
                    >
                      Switch back to Freemium
                    </Button>
                  </div>
                  <p className="mt-4 text-xs text-zinc-500">Prototype only: no payment was taken, and switching back is for reviewers.</p>
                </motion.div>
              ) : (
                <motion.div
                  key="free"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.4, ease: EASE_APPLE }}
                  className="flex flex-1 flex-col"
                >
                  {reason && (
                    <p className="mb-5 flex items-start gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-[13px] leading-snug text-amber-900 ring-1 ring-inset ring-amber-100" role="status">
                      <Info className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                      {reason}
                    </p>
                  )}
                  <p className="mb-3 text-[13px] font-medium uppercase tracking-[0.14em] text-zinc-500 md:hidden">Oikio Pro</p>
                  <h2 id="upgrade-title" className="text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-5xl">
                    Remove the ceiling.
                  </h2>
                  <p className="mt-4 text-pretty text-[15px] leading-relaxed text-zinc-600">
                    Keep everything you have on Freemium and lose the limits. Cancel whenever you like.
                  </p>

                  <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="flex items-baseline gap-1.5">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={price}
                            initial={{ y: 14, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: -14, opacity: 0 }}
                            transition={{ duration: 0.25, ease: EASE_APPLE }}
                            className="text-5xl font-semibold tabular-nums tracking-[-0.04em]"
                          >
                            {formatMoney(price)}
                          </motion.span>
                        </AnimatePresence>
                        <span className="text-sm text-zinc-500">per month</span>
                      </p>
                      <p className="mt-1 h-4 text-xs text-zinc-500">
                        {interval === 'yearly' ? `Billed yearly at ${formatMoney(price * 12)}` : 'Billed monthly'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Segmented<BillingInterval>
                        value={interval}
                        onChange={setInterval}
                        label="Billing interval"
                        layoutId="billing-interval"
                        size="sm"
                        options={[
                          { value: 'monthly', label: 'Monthly' },
                          { value: 'yearly', label: 'Yearly' },
                        ]}
                      />
                      <span className={cn('rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 transition-opacity', interval === 'yearly' ? 'opacity-100' : 'opacity-0')} aria-hidden={interval !== 'yearly'}>
                        Save 20%
                      </span>
                    </div>
                  </div>

                  <ul className="mt-7 flex flex-col gap-3.5">
                    {PRO_FEATURES.map((f) => (
                      <li key={f.title} className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-white">
                          <Check className="size-3" strokeWidth={3} aria-hidden />
                        </span>
                        <span className="text-sm leading-snug">
                          <span className="font-medium text-ink">{f.title}</span>
                          <span className="block text-zinc-500">{f.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto flex flex-col gap-3 pt-8 sm:flex-row sm:items-center">
                    <Button size="lg" onClick={() => void checkout()} disabled={status === 'processing'} className="sm:min-w-52">
                      {status === 'processing' ? (
                        <>
                          <LoaderCircle className="size-4 animate-spin" aria-hidden />
                          Upgrading…
                        </>
                      ) : (
                        'Upgrade to Pro'
                      )}
                    </Button>
                    <Button size="lg" variant="ghost" onClick={closeUpgrade}>
                      Stay on Freemium
                    </Button>
                  </div>
                  {status === 'failed' ? (
                    <p className="mt-4 text-xs text-rose-600" role="alert">
                      The upgrade did not go through. Nothing was charged. Please try again.
                    </p>
                  ) : (
                    <p className="mt-4 text-xs text-zinc-500">Prototype only: no payment is taken.</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </>
  )
}

export function UpgradeModal() {
  const { upgradeOpen } = useUi()
  return <AnimatePresence>{upgradeOpen && <Dialog key="upgrade" />}</AnimatePresence>
}
