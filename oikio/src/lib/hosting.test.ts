import { buildDeployment } from '../services/mock/mockHosting'
import { buildHostingResponse, latencyFor } from './hosting'

const deployment = buildDeployment('Setup hosting architecture')
const base = { region: 'ams', edgeCache: true, autoScale: true, antiGravity: false, tier: 'freemium' } as const

describe('buildHostingResponse', () => {
  it('reflects the chosen region and shared compute on Freemium', () => {
    const r = buildHostingResponse(deployment, { ...base, region: 'sin' })
    expect(r.deployment.region).toBe('sin1')
    expect(r.compute).toMatchObject({ tier: 'shared', dedicated: false, vcpu: 2 })
    expect(r.project.plan).toBe('freemium')
  })

  it('switches to dedicated compute and a higher autoscale ceiling with anti-gravity', () => {
    const r = buildHostingResponse(deployment, { ...base, antiGravity: true, tier: 'pro' })
    expect(r.compute).toMatchObject({ tier: 'anti-gravity', dedicated: true, vcpu: 16, memory_gb: 64 })
    expect(r.autoscale).toEqual({ enabled: true, min: 1, max: 64 })
  })

  it('turns edge cache and autoscale off independently', () => {
    const r = buildHostingResponse(deployment, { ...base, edgeCache: false, autoScale: false })
    expect(r.network.edge_cache).toEqual({ enabled: false })
    expect(r.autoscale).toEqual({ enabled: false })
  })

  it('is deterministic for the same prompt', () => {
    expect(buildDeployment('Setup hosting architecture')).toEqual(deployment)
    expect(buildDeployment('Something else entirely').slug).not.toBe(deployment.slug)
  })
})

describe('latencyFor', () => {
  it('is lowest next to the origin and drops with the edge cache', () => {
    const ams = latencyFor('ams', false)
    expect(ams[0]).toBe(Math.min(...ams))
    latencyFor('ams', true).forEach((ms, i) => expect(ms).toBeLessThan(ams[i]!))
  })
})
