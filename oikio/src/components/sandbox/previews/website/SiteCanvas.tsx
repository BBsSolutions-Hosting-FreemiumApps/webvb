import { useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Heart, Minus, Plus, ShoppingBag } from 'lucide-react'
import type { SitePalette } from '../../../../config/palettes'
import { cn } from '../../../../lib/cn'
import { formatMoney } from '../../../../lib/format'
import { SPRING_SNAP } from '../../../../lib/motion'
import type { GeneratedSite } from '../../../../types/sandbox'
import { ProductArt } from './ProductArt'

export type Viewport = 'desktop' | 'tablet' | 'mobile'

const WIDTHS: Record<Viewport, string> = { desktop: '100%', tablet: '480px', mobile: '330px' }

/**
 * The generated storefront. Layout responds to the width of the frame (container queries), not the
 * window, so the Desktop / Tablet / Phone toggle behaves like real device widths.
 */
export function SiteCanvas({ site, palette, viewport }: { site: GeneratedSite; palette: SitePalette; viewport: Viewport }) {
  const [cart, setCart] = useState<Record<string, number>>({})
  const [liked, setLiked] = useState<Set<string>>(new Set())
  const [justAdded, setJustAdded] = useState<string | null>(null)
  const [cartOpen, setCartOpen] = useState(false)

  const lines = site.products.filter((p) => cart[p.id])
  const count = lines.reduce((n, p) => n + (cart[p.id] ?? 0), 0)
  const total = lines.reduce((sum, p) => sum + p.price * (cart[p.id] ?? 0), 0)

  const add = (id: string, delta = 1) => {
    setCart((c) => {
      const next = Math.max(0, (c[id] ?? 0) + delta)
      const copy = { ...c }
      if (next === 0) delete copy[id]
      else copy[id] = next
      return copy
    })
    if (delta > 0) {
      setJustAdded(id)
      window.setTimeout(() => setJustAdded((cur) => (cur === id ? null : cur)), 1300)
    }
  }

  const toggleLike = (id: string) =>
    setLiked((set) => {
      const next = new Set(set)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const vars = {
    '--primary': palette.primary,
    '--on-primary': palette.onPrimary,
    '--soft': palette.soft,
    '--tint': palette.tint,
  } as CSSProperties

  return (
    <div
      className="mx-auto transition-[width] duration-700 ease-apple"
      style={{ width: WIDTHS[viewport], maxWidth: '100%' }}
    >
      <div className="@container relative overflow-hidden rounded-2xl bg-white text-zinc-900 shadow-float ring-1 ring-black/5" style={vars}>
        <p className="bg-[var(--primary)] px-3 py-1.5 text-center text-[11px] font-medium text-[var(--on-primary)] transition-colors duration-500">
          {site.perks[1] ?? site.perks[0]}
        </p>

        <header className="relative flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 @2xl:px-8">
          <span className="text-[15px] font-semibold tracking-tight">{site.name}</span>
          <nav aria-label="Store" className="hidden items-center gap-5 text-xs text-zinc-600 @xl:flex">
            {site.nav.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setCartOpen((o) => !o)}
            aria-label={`Cart, ${count} items`}
            aria-expanded={cartOpen}
            className="relative flex h-8 items-center gap-1.5 rounded-full bg-[var(--soft)] px-3 text-xs font-medium transition-colors duration-500 hover:bg-[var(--tint)]"
          >
            <ShoppingBag className="size-3.5" aria-hidden />
            <motion.span key={count} initial={{ scale: 1.5 }} animate={{ scale: 1 }} transition={SPRING_SNAP} className="tabular-nums">
              {count}
            </motion.span>
          </button>

          <AnimatePresence>
            {cartOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="absolute right-3 top-full z-20 mt-2 w-64 origin-top-right rounded-2xl bg-white p-3 shadow-float ring-1 ring-black/10 @2xl:right-7"
              >
                {lines.length === 0 ? (
                  <p className="px-1 py-4 text-center text-xs text-zinc-500">Your cart is empty. Add something below.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {lines.map((p) => (
                      <li key={p.id} className="flex items-center gap-2.5">
                        <span className="size-9 shrink-0 overflow-hidden rounded-lg ring-1 ring-black/5">
                          <ProductArt hue={p.hue} variant={site.products.indexOf(p)} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">{p.name}</p>
                          <p className="text-[11px] text-zinc-500">{formatMoney(p.price)}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" aria-label={`Remove one ${p.name}`} onClick={() => add(p.id, -1)} className="flex size-6 items-center justify-center rounded-full bg-zinc-100 hover:bg-zinc-200">
                            <Minus className="size-3" />
                          </button>
                          <span className="w-4 text-center text-xs tabular-nums">{cart[p.id]}</span>
                          <button type="button" aria-label={`Add one more ${p.name}`} onClick={() => add(p.id, 1)} className="flex size-6 items-center justify-center rounded-full bg-zinc-100 hover:bg-zinc-200">
                            <Plus className="size-3" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                  <span className="text-zinc-500">Subtotal</span>
                  <span className="font-semibold tabular-nums">{formatMoney(total)}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <section className="grid items-center gap-6 bg-[var(--soft)] px-4 py-8 transition-colors duration-500 @2xl:grid-cols-2 @2xl:gap-10 @2xl:px-8 @2xl:py-12">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">{site.tagline}</p>
            <h3 className="mt-3 text-balance text-[28px] font-semibold leading-[1.05] tracking-[-0.03em] @2xl:text-[44px]">
              {site.headline}
            </h3>
            <p className="mt-3 max-w-sm text-pretty text-[13px] leading-relaxed text-zinc-600 @2xl:text-sm">{site.subheadline}</p>
            <button
              type="button"
              className="mt-5 inline-flex h-9 items-center rounded-full bg-[var(--primary)] px-5 text-xs font-medium text-[var(--on-primary)] transition-colors duration-500 hover:opacity-90"
            >
              {site.cta}
            </button>
          </div>
          <div className="relative mx-auto aspect-[5/4] w-full max-w-sm">
            {site.products.slice(0, 3).map((p, i) => (
              <motion.div
                key={p.id}
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 5 + i, repeat: Infinity, ease: 'easeInOut', delay: i * 0.6 }}
                className={cn(
                  'absolute overflow-hidden rounded-2xl shadow-float ring-1 ring-black/5',
                  i === 0 && 'left-[6%] top-[8%] w-[52%] rotate-[-4deg]',
                  i === 1 && 'right-[4%] top-[2%] w-[40%] rotate-[5deg]',
                  i === 2 && 'bottom-[2%] left-[34%] w-[38%] rotate-[-1deg]',
                )}
              >
                <ProductArt hue={p.hue} variant={i} />
              </motion.div>
            ))}
          </div>
        </section>

        <section className="px-4 py-8 @2xl:px-8 @2xl:py-10">
          <div className="mb-5 flex items-end justify-between">
            <h4 className="text-lg font-semibold tracking-tight">The collection</h4>
            <span className="text-xs text-zinc-500">{site.products.length} products</span>
          </div>
          <ul className="grid grid-cols-2 gap-3 @2xl:grid-cols-4 @2xl:gap-4">
            {site.products.map((p, i) => (
              <li key={p.id} className="group flex flex-col">
                <div className="relative overflow-hidden rounded-xl ring-1 ring-black/5">
                  <ProductArt hue={p.hue} variant={i} className="transition-transform duration-700 ease-apple group-hover:scale-105" />
                  {p.badge && (
                    <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-zinc-700 backdrop-blur">
                      {p.badge}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleLike(p.id)}
                    aria-pressed={liked.has(p.id)}
                    aria-label={`Save ${p.name}`}
                    className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-white/90 backdrop-blur"
                  >
                    <Heart className={cn('size-3.5 transition-colors', liked.has(p.id) ? 'fill-rose-500 text-rose-500' : 'text-zinc-500')} />
                  </button>
                </div>
                <div className="mt-2.5 flex items-start justify-between gap-2">
                  <p className="text-[13px] font-medium leading-tight">{p.name}</p>
                  <p className="text-[13px] tabular-nums text-zinc-700">{formatMoney(p.price)}</p>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-500">{p.blurb}</p>
                <button
                  type="button"
                  onClick={() => add(p.id)}
                  aria-label={`Add ${p.name} to cart`}
                  className={cn(
                    'mt-3 inline-flex h-8 items-center justify-center gap-1.5 rounded-full text-xs font-medium ring-1 ring-inset transition-colors duration-300',
                    justAdded === p.id
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-white text-zinc-900 ring-zinc-200 hover:bg-[var(--soft)]',
                  )}
                >
                  {justAdded === p.id ? (
                    <>
                      <Check className="size-3.5" aria-hidden /> Added
                    </>
                  ) : (
                    <>
                      <Plus className="size-3.5" aria-hidden /> Add
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid gap-2 border-t border-zinc-100 bg-[var(--soft)] px-4 py-5 text-xs text-zinc-600 transition-colors duration-500 @md:grid-cols-3 @2xl:px-8">
          {site.perks.map((perk) => (
            <p key={perk} className="flex items-center gap-2">
              <Check className="size-3.5 shrink-0 text-[var(--primary)]" aria-hidden />
              {perk}
            </p>
          ))}
        </section>
      </div>
    </div>
  )
}
