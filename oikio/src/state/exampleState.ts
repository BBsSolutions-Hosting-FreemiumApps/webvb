import { DEFAULT_PROMPT, SERVICE_BY_ID } from '../config/services'
import { buildSite } from '../services/mock/mockLlm'
import { initialSandboxState, type SandboxState } from './sandboxReducer'

/**
 * The sandbox opens with a finished sample so the first view shows what the tool does.
 * It is flagged `isExample` and does not count against the Freemium limit.
 *
 * TODO: [Agent Instruction] Once sessions are persisted server-side, open with the user's most recent
 * result instead and keep this static sample only for first-time visitors.
 */
export function createExampleState(): SandboxState {
  const site = buildSite(DEFAULT_PROMPT)
  return {
    ...initialSandboxState,
    prompt: DEFAULT_PROMPT,
    status: 'done',
    runService: 'webdesign',
    nextLogId: 6,
    log: [
      { id: 1, stage: 'understand', message: `Reading prompt · routing to ${SERVICE_BY_ID.webdesign.title}` },
      { id: 2, stage: 'plan', message: `Planning a storefront for ${site.name}` },
      { id: 3, stage: 'compose', message: `Composing hero, ${site.products.length}-product grid and cart` },
      { id: 4, stage: 'compile', message: 'Compiling components · checking contrast and layout' },
      { id: 5, stage: 'render', message: 'Preview ready' },
    ],
    result: {
      id: 'example',
      kind: 'website',
      prompt: DEFAULT_PROMPT,
      createdAt: Date.now(),
      durationMs: 2140,
      isExample: true,
      site,
    },
  }
}
