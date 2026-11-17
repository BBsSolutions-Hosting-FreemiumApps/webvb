import type { ServiceDefinition, ServiceId } from '../types/domain'

/** Single source of truth for the four Oikio services. Pure data: no icons, no classes. */
export const SERVICES: ServiceDefinition[] = [
  {
    id: 'hosting',
    title: 'Lightning-fast Hosting',
    tagline: 'Deploy to the edge in one request.',
    description:
      'Describe the architecture you need and Oikio provisions it: regions, TLS, caching and autoscaling, with a deployment that is live before you finish reading the response.',
    highlights: [
      'Global edge network with HTTP/3 and automatic TLS',
      'Autoscaling from one instance to hundreds',
      'Instant rollbacks and preview URLs for every change',
      'Dedicated anti-gravity compute on Pro',
    ],
    stats: [
      { label: 'Median TTFB', value: '38 ms' },
      { label: 'Uptime', value: '99.99%' },
      { label: 'Edge regions', value: '26' },
    ],
    samplePrompt: 'Set up hosting architecture for a Next.js shop with a European audience',
    modeLabel: 'Hosting',
  },
  {
    id: 'email',
    title: 'Premium Email Infrastructure',
    tagline: 'Campaigns that land in the inbox.',
    description:
      'Draft the campaign, authenticate the domain and check deliverability in one pass. SPF, DKIM and DMARC are generated for you, along with subject lines ranked by predicted opens.',
    highlights: [
      'SPF, DKIM and DMARC records generated and verified',
      'Subject line variants ranked by predicted open rate',
      'Tone control: warm, premium or direct',
      'Dedicated sending IPs and warm-up on Pro',
    ],
    stats: [
      { label: 'Inbox placement', value: '98.4%' },
      { label: 'Setup time', value: '4 min' },
      { label: 'Spam score', value: '0.4' },
    ],
    samplePrompt: 'Draft an email campaign announcing our spring collection to returning customers',
    modeLabel: 'Email',
  },
  {
    id: 'webdesign',
    title: 'Generative Webdesign',
    tagline: 'From a sentence to a working storefront.',
    description:
      'Tell Oikio what you sell and who you sell it to. You get a responsive, accessible storefront with real structure, a cart that works and code you can ship.',
    highlights: [
      'Responsive layouts for desktop, tablet and phone',
      'Accessible by default, with Lighthouse scores shown',
      'Palette and typography you can restyle live',
      'Exportable React code, no lock-in',
    ],
    stats: [
      { label: 'Time to first draft', value: '12 s' },
      { label: 'Lighthouse', value: '98+' },
      { label: 'Pages per prompt', value: '5' },
    ],
    samplePrompt: 'Generate a webshop with AI for a small-batch coffee roaster',
    modeLabel: 'Web',
  },
  {
    id: 'ai',
    title: 'LLM AI Solutions',
    tagline: 'Agents that know your business.',
    description:
      'Turn a description into a working agent: tools, knowledge sources and guardrails, plus a chat you can try immediately. Swap in your own data when you are ready to go live.',
    highlights: [
      'Tool use with order lookups, search and handoff',
      'Grounded answers from your own documents',
      'Guardrails for tone, scope and escalation',
      'Reasoning traces so you can see how it answered',
    ],
    stats: [
      { label: 'First reply', value: '0.9 s' },
      { label: 'Grounded answers', value: '96%' },
      { label: 'Tools per agent', value: 'up to 12' },
    ],
    samplePrompt: 'Build an AI support agent that answers order and shipping questions',
    modeLabel: 'AI',
  },
]

export const SERVICE_BY_ID: Record<ServiceId, ServiceDefinition> = Object.fromEntries(
  SERVICES.map((s) => [s.id, s]),
) as Record<ServiceId, ServiceDefinition>

export const DEFAULT_PROMPT = 'Generate a webshop with AI'

/** Chips under the prompt. Each one classifies to the service it sits in. */
export const PROMPT_SUGGESTIONS: { label: string; prompt: string }[] = [
  { label: 'Webshop', prompt: 'Generate a webshop with AI' },
  { label: 'Hosting architecture', prompt: 'Setup hosting architecture' },
  { label: 'Email campaign', prompt: 'Draft email campaign' },
  { label: 'Support agent', prompt: 'Build an AI support agent for a plant shop' },
]
