import { useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Check, CircleCheck, Lock } from 'lucide-react'
import { cn } from '../../../lib/cn'
import {
  LATENCY_AXIS_MAX,
  REGIONS,
  VIEWER_CITIES,
  buildHostingResponse,
  latencyFor,
} from '../../../lib/hosting'
import { EASE_APPLE } from '../../../lib/motion'
import { useEntitlement } from '../../../state/EntitlementContext'
import { useUi } from '../../../state/UiContext'
import type { HostingResult, RegionId } from '../../../types/sandbox'
import { CodeBlock } from '../../ui/CodeBlock'
import { CopyButton } from '../../ui/CopyButton'
import { Segmented } from '../../ui/Segmented'
import { Switch } from '../../ui/Switch'

function barColor(ms: number): string {
  if (ms <= 50) return 'bg-emerald-500'
  if (ms <= 150) return 'bg-sky-500'
  return 'bg-amber-500'
}

function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export function HostingPreview({ result }: { result: HostingResult }) {
  const { deployment } = result
  const { tier } = useEntitlement()
  const { openUpgrade } = useUi()
  const [region, setRegion] = useState<RegionId>(deployment.defaultRegion)
  const [edgeCache, setEdgeCache] = useState(true)
  const [autoScale, setAutoScale] = useState(true)
  const [antiGravityRequested, setAntiGravityRequested] = useState(false)
  const antiGravity = tier === 'pro' && antiGravityRequested

  const response = useMemo(
    () => buildHostingResponse(deployment, { region, edgeCache, autoScale, antiGravity, tier }),
    [deployment, region, edgeCache, autoScale, antiGravity, tier],
  )
  const json = useMemo(() => JSON.stringify(response, null, 2), [response])

  // Lines that differ from the previous render flash briefly, so a toggle visibly "does" something.
  const previous = useRef<Set<string> | null>(null)
  const flash = useMemo(() => {
    const now = new Set(json.split('\n').map((l) => l.trim()))
    const changed = new Set<string>()
    if (previous.current) for (const line of now) if (!previous.current.has(line)) changed.add(line)
    previous.current = now
    return changed
  }, [json])

  const latencies = latencyFor(region, edgeCache)
  const regionInfo = REGIONS.find((r) => r.id === region) ?? REGIONS[0]!

  const toggleAntiGravity = (next: boolean) => {
    if (tier !== 'pro') openUpgrade('feature')
    else setAntiGravityRequested(next)
  }

  return (
    <div className="h-full overflow-y-auto bg-zinc-50 p-4 @2xl:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-black/5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
          <CircleCheck className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold tracking-tight">Deployment ready</p>
          <p className="truncate font-mono text-xs text-zinc-500">https://{deployment.slug}.oikio.app</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-mono font-medium text-emerald-700 ring-1 ring-inset ring-emerald-100">
            200 OK
          </span>
          <span className="tabular-nums text-zinc-500">ready in {(deployment.readyInMs / 1000).toFixed(2)} s</span>
        </div>
      </div>

      <div className="mt-4 grid gap-4 @2xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card title="Response" action={<CopyButton text={json} tone="light" label="Copy JSON" />}>
          <CodeBlock code={json} language="json" label="Deployment response" animateIn flashLines={flash} className="max-h-[520px]" />
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Configuration">
            <div className="flex flex-col gap-4">
              <div>
                <p className="mb-2 text-xs text-zinc-500">
                  Origin region · <span className="font-medium text-zinc-700">{regionInfo.city}</span>
                </p>
                <Segmented<RegionId>
                  value={region}
                  onChange={setRegion}
                  label="Origin region"
                  layoutId="host-region"
                  size="sm"
                  options={REGIONS.map((r) => ({ value: r.id, label: r.code.slice(0, 3).toUpperCase() }))}
                />
              </div>

              <ul className="flex flex-col divide-y divide-zinc-100">
                <li className="flex items-center justify-between gap-4 py-3">
                  <label htmlFor="sw-edge" className="min-w-0 cursor-pointer">
                    <span className="block text-sm font-medium">Edge cache</span>
                    <span className="block text-xs text-zinc-500">Serve repeat requests from 26 locations</span>
                  </label>
                  <Switch id="sw-edge" checked={edgeCache} onChange={setEdgeCache} label="Edge cache" />
                </li>
                <li className="flex items-center justify-between gap-4 py-3">
                  <label htmlFor="sw-scale" className="min-w-0 cursor-pointer">
                    <span className="block text-sm font-medium">Autoscale</span>
                    <span className="block text-xs text-zinc-500">Add instances when traffic spikes</span>
                  </label>
                  <Switch id="sw-scale" checked={autoScale} onChange={setAutoScale} label="Autoscale" />
                </li>
                <li className="flex items-center justify-between gap-4 py-3">
                  <label htmlFor="sw-ag" className="min-w-0 cursor-pointer">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      Anti-gravity compute
                      {tier !== 'pro' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                          <Lock className="size-2.5" aria-hidden />
                          Pro
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-zinc-500">Dedicated 16 vCPU / 64 GB, no noisy neighbours</span>
                  </label>
                  <Switch id="sw-ag" checked={antiGravity} onChange={toggleAntiGravity} label="Anti-gravity compute" />
                </li>
              </ul>
            </div>
          </Card>

          <Card title="Median latency by visitor location">
            <ul className="flex flex-col gap-3">
              {VIEWER_CITIES.map((city, i) => {
                const ms = latencies[i] ?? 0
                return (
                  <li key={city} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-xs">
                    <span className="truncate text-zinc-600">{city}</span>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                      <motion.div
                        className={cn('h-full rounded-full', barColor(ms))}
                        initial={{ width: 0 }}
                        animate={{ width: `${(ms / LATENCY_AXIS_MAX) * 100}%` }}
                        transition={{ duration: 0.9, ease: EASE_APPLE }}
                      />
                    </div>
                    <span className="text-right font-medium tabular-nums text-zinc-700">{ms} ms</span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-4 text-[11px] text-zinc-500">Simulated round trip times. Bars share one 0 to {LATENCY_AXIS_MAX} ms scale.</p>
          </Card>

          <Card title="Provisioning steps">
            <ol className="flex flex-col gap-3">
              {deployment.timeline.map((step, i) => (
                <motion.li
                  key={step.step}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3 + i * 0.28, duration: 0.5, ease: EASE_APPLE }}
                  className="flex items-center gap-3"
                >
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.45 + i * 0.28, type: 'spring', stiffness: 420, damping: 22 }}
                    className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"
                  >
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-tight">{step.step}</p>
                    <p className="text-xs text-zinc-500">{step.detail}</p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-zinc-500">{step.ms} ms</span>
                </motion.li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}
