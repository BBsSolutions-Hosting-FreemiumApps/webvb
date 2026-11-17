import type { AgentBlueprint, AgentReply, EmailCopy, EmailTone, GeneratedSite } from '../../types/sandbox'
import type { EmailDraft, LlmGateway } from '../types'
import { hashString } from '../../lib/hash'
import { formatBytes } from '../../lib/format'
import { slugify } from '../../lib/slug'
import { pickTheme, type Theme } from './themes'
import type { MockRuntime } from './runtime'

/* ------------------------------------------------------------------ */
/* Pure builders. Also used to pre-render the sandbox's opening sample.  */
/* ------------------------------------------------------------------ */

export function buildSite(prompt: string): GeneratedSite {
  const theme = pickTheme(prompt)
  const seed = hashString(`${prompt}|${theme.id}`)
  const sizes = [1.2, 3.4, 2.8, 3.1, 1.6, 0.9].map((kb, i) => Math.round((kb + ((seed >> i) % 7) / 10) * 1024))
  const [layout = 0, page = 0, grid = 0, cart = 0, catalog = 0, tokens = 0] = sizes
  return {
    name: theme.name,
    tagline: theme.tagline,
    headline: theme.headline,
    subheadline: theme.subheadline,
    cta: theme.cta,
    nav: theme.nav,
    perks: theme.perks,
    products: theme.products.map((p, i) => ({ ...p, id: `${theme.id}-${i}` })),
    files: [
      { path: 'app/layout.tsx', bytes: layout, note: 'Root layout, fonts and metadata' },
      { path: 'app/page.tsx', bytes: page, note: 'Home: hero, collection, perks' },
      { path: 'components/ProductGrid.tsx', bytes: grid, note: 'Responsive grid with quick add' },
      { path: 'components/CartDrawer.tsx', bytes: cart, note: 'Cart state and totals' },
      { path: 'lib/catalog.ts', bytes: catalog, note: `${theme.products.length} products with prices` },
      { path: 'styles/tokens.css', bytes: tokens, note: 'Palette, type scale and spacing' },
    ],
    scores: { performance: 97 + (seed % 4), accessibility: 100, bestPractices: 100, seo: 100 },
    defaultPalette: theme.palette,
  }
}

const TONES: Record<EmailTone, (t: { brand: string; product: string; perk: string }) => EmailCopy> = {
  warm: ({ brand, product, perk }) => ({
    headline: 'Something fresh, just for you.',
    paragraphs: [
      `Hi there. We have been busy at ${brand}, and we could not wait to share it. ${product} is back, and we saved you a first look.`,
      `As a thank-you for coming back: ${perk.toLowerCase()}.`,
    ],
    cta: 'Take a first look',
  }),
  premium: ({ brand, product }) => ({
    headline: 'The new collection, by invitation.',
    paragraphs: [
      `${brand} presents its latest release, made in limited quantity. ${product} leads the collection.`,
      'Returning customers receive early access, ahead of the public launch.',
    ],
    cta: 'View the collection',
  }),
  direct: ({ product, perk }) => ({
    headline: 'New in. Early access is open.',
    paragraphs: [
      `${product} and three more products are live. Returning customers get 48 hours before everyone else.`,
      `${perk}.`,
    ],
    cta: 'Shop now',
  }),
}

export function buildEmailDraft(prompt: string): EmailDraft {
  const theme = pickTheme(prompt)
  const seed = hashString(prompt)
  const brand = theme.name
  const product = theme.products[0]?.name ?? 'The new collection'
  const perk = theme.perks[1] ?? theme.perks[0] ?? 'Free shipping on this order'
  const domain = `mail.${slugify(brand)}.example`
  const jitter = (n: number) => Math.round((n + ((seed >> n) % 10) / 10) * 10) / 10
  return {
    brand,
    fromName: brand,
    fromAddress: `hello@${domain}`,
    audience: 'Returning customers · 12,480 contacts',
    sendWindow: 'Tuesday 10:00, recipient local time',
    preheader: `${perk}. Open for returning customers first.`,
    subjects: [
      { id: 'a', text: `Early access: ${product} is back`, predictedOpenRate: jitter(41) },
      { id: 'b', text: `${brand}: your 48-hour head start`, predictedOpenRate: jitter(46) },
      { id: 'c', text: `A small thank-you from ${brand}`, predictedOpenRate: jitter(43) },
    ],
    copy: {
      warm: TONES.warm({ brand, product, perk }),
      premium: TONES.premium({ brand, product, perk }),
      direct: TONES.direct({ brand, product, perk }),
    },
  }
}

export function buildAgent(prompt: string): AgentBlueprint {
  const theme: Theme = pickTheme(prompt)
  const brand = theme.name
  const product = theme.products[0]?.name ?? 'your order'
  return {
    name: 'Aria',
    role: `Customer support agent for ${brand}`,
    model: 'oikio-llm-1',
    summary: 'Answers order, shipping and returns questions, and hands over to a person when it should.',
    greeting: `Hi, I'm Aria from ${brand}. Ask me about an order, a return or how to look after something you bought.`,
    suggestions: ['Where is my order?', 'How do I return something?', 'Can I talk to a person?'],
    tools: [
      { id: 'orders.lookup', name: 'Orders', detail: 'Look up status by order number or email' },
      { id: 'kb.search', name: 'Knowledge base', detail: 'Search shipping, returns and care guides' },
      { id: 'handoff.human', name: 'Human handoff', detail: 'Escalate with the full conversation' },
    ],
    knowledge: ['Shipping and returns policy', 'Product care guides', 'FAQ (42 articles)'],
    guardrails: [
      'Stays on topic: orders and products only',
      'Never promises refunds above €100 without approval',
      'Escalates when the customer sounds upset',
      "Replies in the customer's language",
    ],
    replies: [
      {
        match: ['order', 'where', 'track', 'shipping', 'delivery', 'arrive', 'parcel'],
        text: 'Your order #48213 left our warehouse this morning and is with the courier. Delivery is expected tomorrow before 18:00, and you will get a message when it is out for delivery.',
        trace: [
          { label: 'orders.lookup · #48213', ms: 118 },
          { label: 'carrier.track', ms: 240 },
        ],
      },
      {
        match: ['return', 'refund', 'exchange', 'send', 'back', 'money'],
        text: 'You can return anything within 30 days, unused and in its packaging. I have emailed you a prepaid label. Refunds reach your account 3 to 5 days after we receive the parcel.',
        trace: [
          { label: 'kb.search · returns policy', ms: 96 },
          { label: 'label.create', ms: 310 },
        ],
      },
      {
        match: ['human', 'person', 'someone', 'complaint', 'manager', 'talk', 'speak'],
        text: 'Of course. I am passing this to a teammate along with our whole conversation, so you will not need to repeat anything. The wait is usually under five minutes.',
        trace: [{ label: 'handoff.human · priority normal', ms: 74 }],
      },
      {
        match: ['care', 'how', 'use', 'wash', 'water', 'instructions', 'look'],
        text: `Short answer: gently, and not too often. The care card in your parcel has the details, and I can send you the full guide for ${product} if you like.`,
        trace: [{ label: 'kb.search · care guides', ms: 88 }],
      },
    ],
    fallback: {
      match: [],
      text: 'I want to get this right, and I could not find that in our policies. I am bringing in a teammate who can help.',
      trace: [
        { label: 'kb.search · no confident match', ms: 102 },
        { label: 'handoff.human', ms: 70 },
      ],
    },
  }
}

export function pickReply(agent: AgentBlueprint, message: string): AgentReply {
  const words: string[] = message.toLowerCase().match(/[a-z]+/g) ?? []
  let best: AgentReply | null = null
  let bestHits = 0
  for (const reply of agent.replies) {
    const hits = reply.match.filter((k) => words.includes(k)).length
    if (hits > bestHits) {
      best = reply
      bestHits = hits
    }
  }
  return best ?? agent.fallback
}

/** Used in the structure tab; kept here because it belongs to the generated site. */
export function siteSummary(site: GeneratedSite): string {
  const total = site.files.reduce((sum, f) => sum + f.bytes, 0)
  return `${site.files.length} files · ${formatBytes(total)}`
}

/* ------------------------------------------------------------------ */
/* Adapter                                                              */
/* ------------------------------------------------------------------ */

export function createMockLlm(rt: MockRuntime): LlmGateway {
  return {
    // TODO: [Agent Instruction] LLM generation: webdesign.
    // Replace this body with a call to the Oikio generation API (or your LLM provider) that returns a
    // `GeneratedSite` validated against the type in src/types/sandbox.ts (use a JSON schema / structured
    // output). Forward model progress through `ctx.progress`, pass `ctx.signal` to fetch, and keep the
    // returned shape identical so the website preview needs no changes.
    async generateSite(prompt, ctx) {
      const site = buildSite(prompt)
      await rt.wait(450, ctx.signal)
      await rt.narrate(ctx, [
        { stage: 'plan', message: `Planning a storefront for ${site.name}`, ms: 650 },
        { stage: 'compose', message: `Composing hero, ${site.products.length}-product grid and cart`, ms: 800 },
        { stage: 'compile', message: 'Compiling components · checking contrast and layout', ms: 600 },
      ])
      return site
    },

    // TODO: [Agent Instruction] LLM generation: email copy.
    // Return an `EmailDraft` (subject variants with predicted open rates, tone variants, preheader).
    // Keep the three tones in `copy` so the preview's tone switcher keeps working.
    async generateEmailDraft(prompt, ctx) {
      const draft = buildEmailDraft(prompt)
      await rt.wait(450, ctx.signal)
      await rt.narrate(ctx, [
        { stage: 'plan', message: `Segmenting audience: ${draft.audience}`, ms: 600 },
        { stage: 'compose', message: 'Writing three subject lines and three tones of voice', ms: 800 },
      ])
      return draft
    },

    // TODO: [Agent Instruction] LLM generation: AI agents.
    // Return an `AgentBlueprint`. In production the `replies` table disappears: `chat()` below calls the
    // model with the blueprint as the system prompt, and the blueprint only keeps persona, tools,
    // knowledge sources and guardrails.
    async generateAgent(prompt, ctx) {
      const agent = buildAgent(prompt)
      await rt.wait(450, ctx.signal)
      await rt.narrate(ctx, [
        { stage: 'plan', message: 'Choosing tools and knowledge sources', ms: 600 },
        { stage: 'compose', message: 'Drafting persona, guardrails and handoff rules', ms: 750 },
        { stage: 'compile', message: 'Running 12 evaluation conversations', ms: 650 },
      ])
      return agent
    },

    // TODO: [Agent Instruction] LLM chat. Stream tokens from the model (SSE or fetch streaming) and
    // resolve with the final text plus tool-call traces. The preview currently animates the text
    // client-side; once real streaming exists, expose an AsyncIterable and drop that animation.
    async chat(agent, message, ctx) {
      await rt.wait(700, ctx?.signal)
      return pickReply(agent, message)
    },
  }
}
