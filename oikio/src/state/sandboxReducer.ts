import type { ServiceId } from '../types/domain'
import type { LogLine, PipelineStage, SandboxMode, SandboxResult, StageEvent } from '../types/sandbox'

export type SandboxStatus = 'idle' | 'running' | 'done' | 'error'

export interface SandboxState {
  prompt: string
  mode: SandboxMode
  status: SandboxStatus
  /** The service of the run in flight (or the last run). */
  runService: ServiceId | null
  stage: PipelineStage | null
  log: LogLine[]
  result: SandboxResult | null
  error: string | null
  nextLogId: number
  /** Bumped whenever something outside the prompt box wants it focused (e.g. "Open in Sandbox"). */
  focusToken: number
}

export type SandboxAction =
  | { type: 'prompt'; value: string }
  | { type: 'mode'; mode: SandboxMode }
  | { type: 'push'; service: ServiceId; prompt: string }
  | { type: 'start'; service: ServiceId }
  | { type: 'stage'; event: StageEvent }
  | { type: 'success'; result: SandboxResult }
  | { type: 'failure'; message: string }
  | { type: 'cancelled' }

export const initialSandboxState: SandboxState = {
  prompt: '',
  mode: 'auto',
  status: 'idle',
  runService: null,
  stage: null,
  log: [],
  result: null,
  error: null,
  nextLogId: 1,
  focusToken: 0,
}

function appendLog(state: SandboxState, event: StageEvent): SandboxState {
  return {
    ...state,
    log: [...state.log, { ...event, id: state.nextLogId }],
    nextLogId: state.nextLogId + 1,
  }
}

export function sandboxReducer(state: SandboxState, action: SandboxAction): SandboxState {
  switch (action.type) {
    case 'prompt':
      return { ...state, prompt: action.value }
    case 'mode':
      return { ...state, mode: action.mode }
    case 'push':
      return { ...state, mode: action.service, prompt: action.prompt, focusToken: state.focusToken + 1 }
    case 'start':
      return {
        ...state,
        status: 'running',
        runService: action.service,
        stage: null,
        log: [],
        error: null,
      }
    case 'stage':
      if (state.status !== 'running') return state
      return { ...appendLog(state, action.event), stage: action.event.stage }
    case 'success':
      return { ...state, status: 'done', result: action.result, stage: null, error: null }
    case 'failure':
      return { ...state, status: 'error', stage: null, error: action.message }
    case 'cancelled':
      return {
        ...appendLog(state, { stage: state.stage ?? 'understand', message: 'Stopped by you' }),
        status: state.result ? 'done' : 'idle',
        stage: null,
      }
  }
}
