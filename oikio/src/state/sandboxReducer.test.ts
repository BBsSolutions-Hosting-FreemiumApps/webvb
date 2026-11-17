import { initialSandboxState, sandboxReducer, type SandboxState } from './sandboxReducer'
import { createExampleState } from './exampleState'

const running = (s: SandboxState = initialSandboxState) => sandboxReducer(s, { type: 'start', service: 'hosting' })

describe('sandboxReducer', () => {
  it('opens on a finished, flagged example', () => {
    const s = createExampleState()
    expect(s.status).toBe('done')
    expect(s.result?.isExample).toBe(true)
    expect(s.log.length).toBeGreaterThan(0)
  })

  it('clears the log and tracks stages while running', () => {
    let s = running(createExampleState())
    expect(s.log).toEqual([])
    expect(s.status).toBe('running')
    s = sandboxReducer(s, { type: 'stage', event: { stage: 'plan', message: 'Planning' } })
    expect(s.stage).toBe('plan')
    expect(s.log).toHaveLength(1)
  })

  it('ignores stage events that arrive after a run ended', () => {
    const s = sandboxReducer(createExampleState(), { type: 'stage', event: { stage: 'plan', message: 'late' } })
    expect(s.log).toHaveLength(createExampleState().log.length)
  })

  it('keeps the previous result when a run is cancelled', () => {
    const example = createExampleState()
    const s = sandboxReducer(running(example), { type: 'cancelled' })
    expect(s.status).toBe('done')
    expect(s.result).toBe(example.result)
    expect(s.log.at(-1)?.message).toMatch(/stopped/i)
  })

  it('goes idle when the first run is cancelled', () => {
    expect(sandboxReducer(running(), { type: 'cancelled' }).status).toBe('idle')
  })

  it('records failures', () => {
    const s = sandboxReducer(running(), { type: 'failure', message: 'boom' })
    expect(s).toMatchObject({ status: 'error', error: 'boom' })
  })

  it('pushing a service pins it, fills the prompt and bumps the focus token', () => {
    const s = sandboxReducer(initialSandboxState, { type: 'push', service: 'email', prompt: 'Draft it' })
    expect(s).toMatchObject({ mode: 'email', prompt: 'Draft it', focusToken: 1 })
  })
})
