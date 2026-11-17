import type { ServiceId } from '../types/domain'

/**
 * Prompt -> service classifier used by "Auto" mode.
 *
 * TODO: [Agent Instruction] Replace with a real intent call (a small, cheap LLM request or an
 * embedding lookup) behind `LlmGateway.classify`. Keep this keyword scorer as the offline
 * fallback so the sandbox still works when the API is unreachable.
 */
const KEYWORDS: Record<ServiceId, Record<string, number>> = {
  hosting: {
    hosting: 4, host: 3, server: 3, servers: 3, deploy: 3, deployment: 3, infrastructure: 3, architecture: 3,
    cdn: 3, dns: 3, domain: 2, ssl: 2, tls: 2, region: 2, regions: 2, kubernetes: 3, scaling: 2, uptime: 2,
    latency: 2, cloud: 2, provision: 3, provisioning: 3,
  },
  email: {
    email: 4, emails: 4, mail: 3, newsletter: 4, campaign: 3, subject: 2, inbox: 2, smtp: 3, spf: 3, dkim: 3,
    dmarc: 3, mailing: 3, drip: 2, broadcast: 2,
  },
  ai: {
    chatbot: 4, agent: 3, agents: 3, assistant: 3, llm: 4, gpt: 3, rag: 3, copilot: 3, bot: 3, summarize: 2,
    classify: 2, ai: 1,
  },
  webdesign: {
    webshop: 4, webstore: 4, website: 4, webdesign: 4, storefront: 4, site: 3, shop: 3, ecommerce: 3,
    landing: 3, portfolio: 3, page: 2, pages: 2, design: 2, store: 2, web: 2, ui: 1,
  },
}

const PHRASES: { service: ServiceId; phrase: string; weight: number }[] = [
  { service: 'ai', phrase: 'ai agent', weight: 3 },
  { service: 'ai', phrase: 'support agent', weight: 3 },
  { service: 'ai', phrase: 'chat bot', weight: 3 },
  { service: 'email', phrase: 'e-mail', weight: 3 },
]

const ORDER: ServiceId[] = ['webdesign', 'hosting', 'email', 'ai']

export function scoreIntents(prompt: string): Record<ServiceId, number> {
  const text = prompt.toLowerCase()
  const words = text.match(/[a-z0-9]+/g) ?? []
  const scores: Record<ServiceId, number> = { hosting: 0, email: 0, webdesign: 0, ai: 0 }
  for (const service of ORDER) {
    const table = KEYWORDS[service]
    for (const word of words) scores[service] += table[word] ?? 0
  }
  for (const { service, phrase, weight } of PHRASES) {
    if (text.includes(phrase)) scores[service] += weight
  }
  return scores
}

/** Highest score wins; ties and empty prompts fall back to webdesign, the flagship demo. */
export function classifyIntent(prompt: string): ServiceId {
  const scores = scoreIntents(prompt)
  let best: ServiceId = 'webdesign'
  for (const service of ORDER) {
    if (scores[service] > scores[best]) best = service
  }
  return best
}
