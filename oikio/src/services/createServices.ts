import type { Services } from './types'
import { createMockServices } from './mock'

/**
 * The one place that decides which adapters the app runs on.
 *
 * TODO: [Agent Instruction] Go live. Implement the four ports in `src/services/live/` (one file each:
 * llm.ts, hosting.ts, email.ts, billing.ts) as thin `fetch` clients for your backend, authenticated with
 * the user's session, honouring `ctx.signal`. Then return them below when `VITE_OIKIO_BACKEND === 'live'`.
 * Keep the mock path as the default so `npm run dev` still works without any backend. A contract test per
 * port (run the same assertions against mock and live) is the cheapest way to keep them aligned.
 */
export function createServices(env: Pick<ImportMetaEnv, 'VITE_OIKIO_BACKEND'> = import.meta.env): Services {
  if (env.VITE_OIKIO_BACKEND === 'live') {
    console.warn('[oikio] VITE_OIKIO_BACKEND=live is set but no live adapters exist yet. Using mocks.')
  }
  return createMockServices()
}
