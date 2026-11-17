import { motion } from 'framer-motion'
import { useActiveSection } from '../../hooks/useActiveSection'
import { cn } from '../../lib/cn'
import { SPRING_SNAP } from '../../lib/motion'
import { scrollToId } from '../../lib/scroll'
import { useEntitlement } from '../../state/EntitlementContext'
import { useUi } from '../../state/UiContext'
import { TierPill } from '../upgrade/TierPill'
import { Button } from '../ui/Button'
import { Logo } from '../ui/Logo'

const LINKS = [
  { id: 'sandbox', label: 'Sandbox' },
  { id: 'services', label: 'Services' },
  { id: 'pro', label: 'Pro' },
] as const

const SECTION_IDS = LINKS.map((l) => l.id)

/** Floating glass navigation. Shows the tier at all times and carries the one persistent upgrade entry. */
export function Navbar() {
  const active = useActiveSection(SECTION_IDS)
  const { tier } = useEntitlement()
  const { openUpgrade } = useUi()

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-3 pt-[calc(env(safe-area-inset-top,0px)+12px)] sm:px-5">
      <motion.nav
        aria-label="Primary"
        initial={{ y: -28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 180, damping: 24, delay: 0.1 }}
        className="pointer-events-auto flex w-full max-w-4xl items-center justify-between gap-2 rounded-full border border-black/[0.06] bg-white/70 py-2 pl-4 pr-2 shadow-[0_8px_32px_-12px_rgba(0,0,0,0.18)] backdrop-blur-xl backdrop-saturate-150"
      >
        <a
          href="#top"
          aria-label="Oikio, back to top"
          onClick={(e) => {
            e.preventDefault()
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          className="rounded-full"
        >
          <Logo />
        </a>

        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map((link) => (
            <li key={link.id}>
              <a
                href={`#${link.id}`}
                onClick={(e) => {
                  e.preventDefault()
                  scrollToId(link.id)
                }}
                aria-current={active === link.id ? 'true' : undefined}
                className={cn(
                  'relative inline-flex h-8 items-center rounded-full px-4 text-[13px] font-medium tracking-tight transition-colors',
                  active === link.id ? 'text-ink' : 'text-zinc-500 hover:text-ink',
                )}
              >
                {active === link.id && (
                  <motion.span
                    layoutId="nav-active"
                    transition={SPRING_SNAP}
                    className="absolute inset-0 rounded-full bg-zinc-900/[0.06]"
                  />
                )}
                <span className="relative">{link.label}</span>
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1.5">
          <TierPill />
          <Button size="sm" onClick={() => openUpgrade('manual')}>
            {tier === 'pro' ? 'Plan' : 'Upgrade'}
          </Button>
        </div>
      </motion.nav>
    </header>
  )
}
