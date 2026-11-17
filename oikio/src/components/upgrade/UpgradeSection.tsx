import { ArrowRight, Check } from 'lucide-react'
import { FREE_DAILY_LIMIT } from '../../config/plans'
import { useEntitlement } from '../../state/EntitlementContext'
import { useUi } from '../../state/UiContext'
import { Section } from '../layout/Section'
import { Button } from '../ui/Button'
import { Reveal } from '../ui/Reveal'
import { AntiGravityRack } from './AntiGravityRack'

/** A calm end-of-page band. It never interrupts: the modal only opens when asked for. */
export function UpgradeSection() {
  const { openUpgrade } = useUi()
  const { tier } = useEntitlement()
  const isPro = tier === 'pro'

  return (
    <Section id="pro" tone="subtle" className="py-20 sm:py-28">
      <Reveal>
        <div className="relative overflow-hidden rounded-[32px] bg-[#0b0b0d] px-7 py-12 text-white sm:px-14 sm:py-16">
          <div
            aria-hidden
            className="absolute inset-0"
            style={{ background: 'radial-gradient(50% 70% at 82% 45%, rgba(56,189,248,0.2), transparent 70%), radial-gradient(35% 45% at 8% 100%, rgba(251,191,36,0.1), transparent 70%)' }}
          />
          <div className="relative grid items-center gap-10 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div>
              <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-sky-200">{isPro ? 'Your plan' : 'Upgrade path'}</p>
              <h2 className="mt-4 text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-5xl">
                {isPro ? 'Pro is on. Build without limits.' : 'Start free. Scale without gravity.'}
              </h2>
              <p className="mt-5 max-w-lg text-pretty text-[17px] leading-relaxed text-zinc-300">
                {isPro
                  ? 'Unlimited generations and dedicated anti-gravity compute are active on this account.'
                  : `Freemium gives you ${FREE_DAILY_LIMIT} generations a day, for as long as you like. When a project outgrows the sandbox, Pro lifts the limit and gives it a dedicated server.`}
              </p>
              <ul className="mt-7 flex flex-col gap-3 text-[15px] text-zinc-200">
                {['Unlimited sandbox generations', 'Dedicated anti-gravity server power', 'Dedicated sending IPs and custom domains'].map((f) => (
                  <li key={f} className="flex items-center gap-3">
                    <Check className="size-4 shrink-0 text-sky-300" strokeWidth={3} aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button variant="light" size="lg" onClick={() => openUpgrade('manual')}>
                  {isPro ? 'View plan' : 'See what Pro includes'}
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
                {!isPro && <span className="text-sm text-zinc-400">Freemium stays free.</span>}
              </div>
            </div>
            <AntiGravityRack />
          </div>
        </div>
      </Reveal>
    </Section>
  )
}
