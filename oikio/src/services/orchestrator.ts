import { SERVICE_BY_ID } from '../config/services'
import type { SandboxRequest, SandboxResult, StageEvent } from '../types/sandbox'
import type { PortContext, Services } from './types'

export interface RunOptions {
  signal?: AbortSignal
  onStage?: (event: StageEvent) => void
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

let counter = 0
function nextRunId(): string {
  counter += 1
  return `run_${Date.now().toString(36)}${counter.toString(36)}`
}

/**
 * Turns one sandbox request into one result by calling the right ports. This file contains no
 * mock data and no timing: swap the adapters in `createServices()` and it works unchanged.
 */
export async function runSandbox(
  request: SandboxRequest,
  services: Services,
  options: RunOptions = {},
): Promise<SandboxResult> {
  const startedAt = Date.now()
  const ctx: PortContext = { signal: options.signal, progress: (event) => options.onStage?.(event) }
  const base = () => ({ id: nextRunId(), prompt: request.prompt, createdAt: Date.now(), durationMs: Date.now() - startedAt })

  ctx.progress({
    stage: 'understand',
    message: `Reading prompt · routing to ${SERVICE_BY_ID[request.service].title}`,
  })

  let result: SandboxResult
  switch (request.service) {
    case 'webdesign': {
      const site = await services.llm.generateSite(request.prompt, ctx)
      result = { ...base(), kind: 'website', site }
      break
    }
    case 'hosting': {
      const deployment = await services.hosting.provision({ prompt: request.prompt, tier: request.tier }, ctx)
      result = { ...base(), kind: 'hosting', deployment }
      break
    }
    case 'email': {
      const draft = await services.llm.generateEmailDraft(request.prompt, ctx)
      const domain = draft.fromAddress.split('@')[1] ?? 'mail.example.com'
      const auth = await services.email.authenticateDomain({ domain, tier: request.tier }, ctx)
      result = { ...base(), kind: 'email', campaign: { ...draft, ...auth } }
      break
    }
    case 'ai': {
      const agent = await services.llm.generateAgent(request.prompt, ctx)
      result = { ...base(), kind: 'ai', agent }
      break
    }
  }

  ctx.progress({ stage: 'render', message: 'Preview ready' })
  return result
}
