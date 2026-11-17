import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FileCode2, Monitor, Smartphone, Tablet } from 'lucide-react'
import { PALETTE_BY_ID, SITE_PALETTES } from '../../../config/palettes'
import { cn } from '../../../lib/cn'
import { formatBytes } from '../../../lib/format'
import { buildSiteCode } from '../../../lib/siteCode'
import type { WebsiteResult } from '../../../types/sandbox'
import { CodeBlock } from '../../ui/CodeBlock'
import { CopyButton } from '../../ui/CopyButton'
import { Segmented } from '../../ui/Segmented'
import { SiteCanvas, type Viewport } from './website/SiteCanvas'

type Tab = 'preview' | 'structure' | 'code'

function ScoreRing({ label, value }: { label: string; value: number }) {
  const r = 22
  const c = 2 * Math.PI * r
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative size-14">
        <svg viewBox="0 0 56 56" className="size-full -rotate-90" aria-hidden>
          <circle cx="28" cy="28" r={r} fill="none" stroke="#e4e4e7" strokeWidth="4" />
          <motion.circle
            cx="28"
            cy="28"
            r={r}
            fill="none"
            stroke="#10b981"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={c}
            initial={{ strokeDashoffset: c }}
            animate={{ strokeDashoffset: c * (1 - value / 100) }}
            transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">{value}</span>
      </div>
      <span className="text-center text-[11px] leading-tight text-zinc-500">{label}</span>
    </div>
  )
}

export function WebsitePreview({ result }: { result: WebsiteResult }) {
  const { site } = result
  const [tab, setTab] = useState<Tab>('preview')
  const [viewport, setViewport] = useState<Viewport>('desktop')
  const [paletteId, setPaletteId] = useState(site.defaultPalette)
  const palette = PALETTE_BY_ID[paletteId] ?? SITE_PALETTES[0]!
  const code = useMemo(() => buildSiteCode(site, palette), [site, palette])

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-zinc-100 px-4 py-2.5">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          label="Preview section"
          layoutId="web-tab"
          size="sm"
          options={[
            { value: 'preview', label: 'Preview' },
            { value: 'structure', label: 'Structure' },
            { value: 'code', label: 'Code' },
          ]}
        />
        {tab === 'preview' && (
          <div className="flex items-center gap-3">
            <div role="radiogroup" aria-label="Accent colour" className="flex items-center gap-1.5">
              {SITE_PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={paletteId === p.id}
                  aria-label={p.label}
                  title={p.label}
                  onClick={() => setPaletteId(p.id)}
                  className={cn(
                    'size-5 rounded-full ring-offset-2 transition-shadow',
                    paletteId === p.id ? 'ring-2 ring-zinc-900' : 'ring-1 ring-black/10 hover:ring-black/30',
                  )}
                  style={{ background: p.primary }}
                />
              ))}
            </div>
            <Segmented<Viewport>
              value={viewport}
              onChange={setViewport}
              label="Device width"
              layoutId="web-viewport"
              size="sm"
              options={[
                { value: 'desktop', label: 'Desktop', icon: <Monitor className="size-3.5" aria-hidden /> },
                { value: 'tablet', label: 'Tablet', icon: <Tablet className="size-3.5" aria-hidden /> },
                { value: 'mobile', label: 'Phone', icon: <Smartphone className="size-3.5" aria-hidden /> },
              ]}
              iconOnly
            />
          </div>
        )}
        {tab === 'code' && <CopyButton text={code} tone="light" label="Copy code" />}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-50 p-4">
        <AnimatePresence mode="wait" initial={false}>
          {tab === 'preview' && (
            <motion.div key="preview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <SiteCanvas site={site} palette={palette} viewport={viewport} />
            </motion.div>
          )}

          {tab === 'structure' && (
            <motion.div
              key="structure"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col gap-4"
            >
              <section className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
                <h3 className="text-sm font-semibold tracking-tight">Generated files</h3>
                <ul className="mt-3 divide-y divide-zinc-100">
                  {site.files.map((file) => (
                    <li key={file.path} className="flex items-center gap-3 py-2.5">
                      <FileCode2 className="size-4 shrink-0 text-zinc-400" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-[13px] text-ink">{file.path}</p>
                        <p className="truncate text-xs text-zinc-500">{file.note}</p>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-zinc-500">{formatBytes(file.bytes)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
                <h3 className="text-sm font-semibold tracking-tight">Quality checks</h3>
                <div className="mt-4 grid grid-cols-4 gap-2">
                  <ScoreRing label="Performance" value={site.scores.performance} />
                  <ScoreRing label="Accessibility" value={site.scores.accessibility} />
                  <ScoreRing label="Best practices" value={site.scores.bestPractices} />
                  <ScoreRing label="SEO" value={site.scores.seo} />
                </div>
              </section>
            </motion.div>
          )}

          {tab === 'code' && (
            <motion.div key="code" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
              <CodeBlock code={code} language="tsx" label="Generated source code" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
