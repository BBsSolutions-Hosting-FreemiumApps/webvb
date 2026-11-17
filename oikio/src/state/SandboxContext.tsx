import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import { SERVICE_BY_ID } from '../config/services'
import { classifyIntent } from '../lib/intent'
import { isAbortError, runSandbox } from '../services/orchestrator'
import { useServices } from '../services/ServicesContext'
import type { ServiceId } from '../types/domain'
import type { SandboxMode } from '../types/sandbox'
import { useEntitlement } from './EntitlementContext'
import { createExampleState } from './exampleState'
import { sandboxReducer, type SandboxState } from './sandboxReducer'
import { useUi } from './UiContext'

export interface SandboxApi {
  state: SandboxState
  /** The service the next run will use: the pinned mode, or the prompt's detected intent. */
  resolvedService: ServiceId
  setPrompt: (value: string) => void
  setMode: (mode: SandboxMode) => void
  /** Pre-fill the sandbox from elsewhere on the page (service cards). Does not run anything. */
  pushService: (service: ServiceId) => void
  run: () => Promise<void>
  cancel: () => void
}

const SandboxContext = createContext<SandboxApi | null>(null)

export function SandboxProvider({ children, initial }: { children: ReactNode; initial?: SandboxState }) {
  const services = useServices()
  const entitlement = useEntitlement()
  const ui = useUi()
  const [state, dispatch] = useReducer(sandboxReducer, initial, (seed) => seed ?? createExampleState())
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  const resolvedService: ServiceId = state.mode === 'auto' ? classifyIntent(state.prompt) : state.mode

  const setPrompt = useCallback((value: string) => dispatch({ type: 'prompt', value }), [])
  const setMode = useCallback((mode: SandboxMode) => dispatch({ type: 'mode', mode }), [])
  const pushService = useCallback(
    (service: ServiceId) => dispatch({ type: 'push', service, prompt: SERVICE_BY_ID[service].samplePrompt }),
    [],
  )
  const cancel = useCallback(() => abortRef.current?.abort(), [])

  const { tier, remaining, canGenerate, consume } = entitlement
  const { openUpgrade, showNudge } = ui

  const run = useCallback(async () => {
    const prompt = state.prompt.trim()
    if (state.status === 'running' || !prompt) return
    if (!canGenerate) {
      openUpgrade('limit')
      return
    }
    const service = state.mode === 'auto' ? classifyIntent(prompt) : state.mode
    const controller = new AbortController()
    abortRef.current = controller
    dispatch({ type: 'start', service })
    try {
      const result = await runSandbox({ prompt, service, tier }, services, {
        signal: controller.signal,
        onStage: (event) => dispatch({ type: 'stage', event }),
      })
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
      dispatch({ type: 'success', result })
      consume()
      if (remaining !== null && remaining - 1 <= 1) showNudge()
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) dispatch({ type: 'cancelled' })
      else dispatch({ type: 'failure', message: error instanceof Error ? error.message : 'Something went wrong.' })
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [state.prompt, state.mode, state.status, canGenerate, tier, remaining, services, consume, openUpgrade, showNudge])

  const value = useMemo<SandboxApi>(
    () => ({ state, resolvedService, setPrompt, setMode, pushService, run, cancel }),
    [state, resolvedService, setPrompt, setMode, pushService, run, cancel],
  )
  return <SandboxContext.Provider value={value}>{children}</SandboxContext.Provider>
}

export function useSandbox(): SandboxApi {
  const ctx = useContext(SandboxContext)
  if (!ctx) throw new Error('useSandbox must be used inside <SandboxProvider>')
  return ctx
}
