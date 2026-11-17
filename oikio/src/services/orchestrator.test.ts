import { createMockServices } from './mock'
import { isAbortError, runSandbox } from './orchestrator'
import { PIPELINE_STAGES, type StageEvent } from '../types/sandbox'

const services = createMockServices({ speed: 0 })

describe('runSandbox', () => {
  it.each([
    ['webdesign', 'website'],
    ['hosting', 'hosting'],
    ['email', 'email'],
    ['ai', 'ai'],
  ] as const)('turns a %s request into a %s result', async (service, kind) => {
    const stages: StageEvent[] = []
    const result = await runSandbox({ prompt: 'a coffee roaster', service, tier: 'freemium' }, services, {
      onStage: (e) => stages.push(e),
    })
    expect(result.kind).toBe(kind)
    expect(result.prompt).toBe('a coffee roaster')
    expect(result.isExample).toBeUndefined()
    // Every run narrates in pipeline order and finishes on "render".
    const order = stages.map((s) => PIPELINE_STAGES.indexOf(s.stage))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(stages[0]?.stage).toBe('understand')
    expect(stages.at(-1)?.stage).toBe('render')
  })

  it('picks the storefront theme from the prompt', async () => {
    const result = await runSandbox({ prompt: 'webshop for sneakers', service: 'webdesign', tier: 'freemium' }, services)
    expect(result.kind === 'website' && result.site.name).toBe('Stride Lab')
  })

  it('shows the Pro IP check as a warning on Freemium and a pass on Pro', async () => {
    const run = (tier: 'freemium' | 'pro') => runSandbox({ prompt: 'email campaign', service: 'email', tier }, services)
    const status = async (tier: 'freemium' | 'pro') => {
      const r = await run(tier)
      return r.kind === 'email' ? r.campaign.checks.find((c) => c.id === 'ip')?.status : undefined
    }
    expect(await status('freemium')).toBe('warn')
    expect(await status('pro')).toBe('pass')
  })

  it('rejects with an abort error when the signal fires', async () => {
    const slow = createMockServices({ speed: 1 })
    const controller = new AbortController()
    const promise = runSandbox({ prompt: 'hosting', service: 'hosting', tier: 'freemium' }, slow, {
      signal: controller.signal,
    })
    controller.abort()
    await expect(promise).rejects.toSatisfy(isAbortError)
  })
})

describe('mock llm.chat', () => {
  it('answers by keyword and falls back to a handoff', async () => {
    const result = await runSandbox({ prompt: 'support agent', service: 'ai', tier: 'freemium' }, services)
    if (result.kind !== 'ai') throw new Error('expected ai result')
    const track = await services.llm.chat(result.agent, 'Where is my order?')
    expect(track.trace[0]?.label).toMatch(/orders\.lookup/)
    const nonsense = await services.llm.chat(result.agent, 'purple monkey dishwasher')
    expect(nonsense.trace.some((t) => t.label.startsWith('handoff'))).toBe(true)
  })
})
