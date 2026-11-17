import type { HostingDeployment, RegionId } from '../types/sandbox'
import type { Tier } from '../types/domain'

export interface RegionInfo {
  id: RegionId
  code: string
  city: string
}

export const REGIONS: RegionInfo[] = [
  { id: 'ams', code: 'ams1', city: 'Amsterdam' },
  { id: 'fra', code: 'fra1', city: 'Frankfurt' },
  { id: 'iad', code: 'iad1', city: 'Washington DC' },
  { id: 'sin', code: 'sin1', city: 'Singapore' },
]

/** Cities the latency chart measures from, in the same order as the rows in LATENCY_MS. */
export const VIEWER_CITIES = ['Amsterdam', 'New York', 'São Paulo', 'Singapore'] as const

/** Median round trip in ms from each viewer city to an origin region. */
const LATENCY_MS: Record<RegionId, number[]> = {
  ams: [14, 86, 198, 172],
  fra: [22, 92, 204, 160],
  iad: [88, 18, 124, 232],
  sin: [168, 226, 322, 12],
}

/** The scale the latency bars are drawn against, so bars stay comparable between toggles. */
export const LATENCY_AXIS_MAX = 340

export function latencyFor(region: RegionId, edgeCache: boolean): number[] {
  return LATENCY_MS[region].map((ms) => (edgeCache ? Math.max(6, Math.round(ms * 0.28)) : ms))
}

export interface HostingOptions {
  region: RegionId
  edgeCache: boolean
  autoScale: boolean
  antiGravity: boolean
  tier: Tier
}

/** Pure: the JSON body the sandbox shows is always derived from the deployment + the toggles. */
export function buildHostingResponse(d: HostingDeployment, o: HostingOptions) {
  const region = REGIONS.find((r) => r.id === o.region) ?? REGIONS[0]!
  return {
    status: 'provisioned',
    request_id: d.requestId,
    project: { id: d.projectId, name: d.slug, stack: d.stack, plan: o.tier },
    deployment: {
      url: `https://${d.slug}.oikio.app`,
      region: region.code,
      state: 'ready',
      ready_in_ms: d.readyInMs,
    },
    network: {
      http: 'h3',
      tls: { protocol: 'TLS 1.3', certificate: 'issued' },
      edge_cache: o.edgeCache ? { enabled: true, ttl_s: 3600, hit_ratio: 0.94 } : { enabled: false },
    },
    compute: o.antiGravity
      ? { tier: 'anti-gravity', dedicated: true, vcpu: 16, memory_gb: 64 }
      : { tier: 'shared', dedicated: false, vcpu: 2, memory_gb: 4 },
    autoscale: o.autoScale ? { enabled: true, min: 1, max: o.antiGravity ? 64 : 8 } : { enabled: false },
    dns: d.dns.map(({ type, name, value }) => ({ type, name, value })),
  }
}
