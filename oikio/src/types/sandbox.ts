import type { ServiceId, Tier } from './domain'

/** What the user picked in the mode selector. `auto` classifies the prompt. */
export type SandboxMode = 'auto' | ServiceId

export interface SandboxRequest {
  prompt: string
  service: ServiceId
  tier: Tier
}

/* ------------------------------------------------------------------ */
/* Pipeline progress                                                   */
/* ------------------------------------------------------------------ */

export const PIPELINE_STAGES = ['understand', 'plan', 'compose', 'compile', 'render'] as const
export type PipelineStage = (typeof PIPELINE_STAGES)[number]

export interface StageEvent {
  stage: PipelineStage
  message: string
}

export interface LogLine extends StageEvent {
  id: number
}

/* ------------------------------------------------------------------ */
/* Results (discriminated on `kind`)                                   */
/* ------------------------------------------------------------------ */

interface ResultBase {
  id: string
  prompt: string
  createdAt: number
  durationMs: number
  /** Present on the pre-rendered sample the sandbox opens with. */
  isExample?: boolean
}

/* Generative webdesign ------------------------------------------------ */

export interface SiteProduct {
  id: string
  name: string
  blurb: string
  price: number
  badge?: string
  /** 0-360, drives the product art tint. */
  hue: number
}

export interface SiteFile {
  path: string
  bytes: number
  note: string
}

export interface GeneratedSite {
  name: string
  tagline: string
  headline: string
  subheadline: string
  cta: string
  nav: string[]
  products: SiteProduct[]
  perks: string[]
  files: SiteFile[]
  scores: { performance: number; accessibility: number; bestPractices: number; seo: number }
  defaultPalette: string
}

export interface WebsiteResult extends ResultBase {
  kind: 'website'
  site: GeneratedSite
}

/* Hosting ------------------------------------------------------------- */

export type RegionId = 'ams' | 'fra' | 'iad' | 'sin'

export interface DnsRecord {
  type: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT'
  name: string
  value: string
  note?: string
}

export interface HostingDeployment {
  projectId: string
  slug: string
  stack: string
  requestId: string
  defaultRegion: RegionId
  readyInMs: number
  dns: DnsRecord[]
  timeline: { step: string; detail: string; ms: number }[]
}

export interface HostingResult extends ResultBase {
  kind: 'hosting'
  deployment: HostingDeployment
}

/* Email --------------------------------------------------------------- */

export type EmailTone = 'warm' | 'premium' | 'direct'

export interface EmailCopy {
  headline: string
  paragraphs: string[]
  cta: string
}

export interface DeliverabilityCheck {
  id: string
  label: string
  detail: string
  status: 'pass' | 'warn'
}

export interface EmailCampaign {
  brand: string
  fromName: string
  fromAddress: string
  audience: string
  sendWindow: string
  preheader: string
  subjects: { id: string; text: string; predictedOpenRate: number }[]
  copy: Record<EmailTone, EmailCopy>
  checks: DeliverabilityCheck[]
  dns: DnsRecord[]
  spamScore: number
}

export interface EmailResult extends ResultBase {
  kind: 'email'
  campaign: EmailCampaign
}

/* LLM solutions ------------------------------------------------------- */

export interface AgentTrace {
  label: string
  ms: number
}

export interface AgentReply {
  /** Lower-case keywords; the mock picks the reply with the most hits. */
  match: string[]
  text: string
  trace: AgentTrace[]
}

export interface AgentBlueprint {
  name: string
  role: string
  model: string
  summary: string
  greeting: string
  suggestions: string[]
  tools: { id: string; name: string; detail: string }[]
  knowledge: string[]
  guardrails: string[]
  replies: AgentReply[]
  fallback: AgentReply
}

export interface AiResult extends ResultBase {
  kind: 'ai'
  agent: AgentBlueprint
}

export type SandboxResult = WebsiteResult | HostingResult | EmailResult | AiResult
export type ResultKind = SandboxResult['kind']
