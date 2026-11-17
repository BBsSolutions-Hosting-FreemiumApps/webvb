import type { DnsRecord, HostingDeployment } from '../../types/sandbox'
import type { HostingProvisioner } from '../types'
import { hashString, hex, pick } from '../../lib/hash'
import type { MockRuntime } from './runtime'

const NAMES = ['atlas', 'orbit', 'nimbus', 'halo', 'lumen', 'cirrus', 'vega', 'zenith']

function stackFor(prompt: string): string {
  const p = prompt.toLowerCase()
  if (/wordpress|woocommerce/.test(p)) return 'WordPress 6.8 · PHP 8.3'
  if (/laravel|php/.test(p)) return 'Laravel 12 · PHP 8.3'
  if (/django|python/.test(p)) return 'Django 5 · Python 3.13'
  if (/astro|static|blog|docs/.test(p)) return 'Astro 5 · Static'
  if (/next/.test(p)) return 'Next.js 15 · Node 22'
  return 'Node 22 · Edge runtime'
}

export function buildDeployment(prompt: string): HostingDeployment {
  const seed = hashString(prompt)
  const slug = `${pick(NAMES, seed)}-${hex(seed, 4)}`
  const last = 10 + (seed % 200)
  const dns: DnsRecord[] = [
    { type: 'A', name: '@', value: `203.0.113.${last}`, note: 'Anycast edge address' },
    { type: 'AAAA', name: '@', value: `2001:db8:oikio::${last.toString(16)}` },
    { type: 'CNAME', name: 'www', value: `${slug}.oikio.app` },
  ]
  return {
    projectId: `prj_${hex(seed >>> 3, 10)}`,
    slug,
    stack: stackFor(prompt),
    requestId: `req_${hex(seed >>> 5, 8)}`,
    defaultRegion: 'ams',
    readyInMs: 1200 + (seed % 700),
    dns,
    timeline: [
      { step: 'DNS zone created', detail: `${dns.length} records published`, ms: 120 + (seed % 40) },
      { step: 'TLS certificate issued', detail: 'TLS 1.3, auto-renewing', ms: 340 + (seed % 90) },
      { step: 'Replicated to edge', detail: '26 locations warmed', ms: 610 + (seed % 120) },
      { step: 'Health checks passed', detail: '3 of 3 probes returned 200', ms: 180 + (seed % 60) },
    ],
  }
}

export function createMockHosting(rt: MockRuntime): HostingProvisioner {
  return {
    // TODO: [Agent Instruction] Hosting provisioning.
    // Call the real provisioning API here (create project, pick regions, issue TLS, publish DNS) and
    // resolve with a `HostingDeployment`. Stream each step through `ctx.progress` as the platform reports
    // it. Credentials must live server-side: call your own backend, never a cloud provider directly from
    // the browser. Respect `spec.tier`: shared compute for 'freemium', dedicated for 'pro'.
    async provision(spec, ctx) {
      const deployment = buildDeployment(spec.prompt)
      await rt.wait(450, ctx.signal)
      await rt.narrate(ctx, [
        { stage: 'plan', message: `Detected stack: ${deployment.stack}`, ms: 600 },
        { stage: 'compose', message: 'Allocating edge nodes in 4 regions', ms: 800 },
        { stage: 'compile', message: 'Issuing TLS certificate · running health checks', ms: 700 },
      ])
      return deployment
    },
  }
}
