/**
 * Backend ports.
 *
 * The UI never talks to a vendor SDK or a fetch URL directly. It talks to these four
 * interfaces, obtained through `useServices()`. The prototype ships mock adapters
 * (./mock). To go live, implement the same interfaces over HTTP and return them from
 * `createServices()`; nothing in components/ or state/ needs to change.
 */
import type { BillingInterval, Tier } from '../types/domain'
import type {
  AgentBlueprint,
  AgentReply,
  DeliverabilityCheck,
  DnsRecord,
  EmailCampaign,
  GeneratedSite,
  HostingDeployment,
  StageEvent,
} from '../types/sandbox'

export interface PortContext {
  /** Aborted when the user presses Stop or leaves the page. Honour it on every await. */
  signal?: AbortSignal
  /** Narrate pipeline progress. The terminal in the sandbox renders these live. */
  progress: (event: StageEvent) => void
}

/* ---- LLM generation ------------------------------------------------ */

export type EmailDraft = Pick<
  EmailCampaign,
  'brand' | 'fromName' | 'fromAddress' | 'audience' | 'sendWindow' | 'preheader' | 'subjects' | 'copy'
>

export interface LlmGateway {
  generateSite(prompt: string, ctx: PortContext): Promise<GeneratedSite>
  generateEmailDraft(prompt: string, ctx: PortContext): Promise<EmailDraft>
  generateAgent(prompt: string, ctx: PortContext): Promise<AgentBlueprint>
  /** One turn of the agent chat shown in the AI preview. */
  chat(agent: AgentBlueprint, message: string, ctx?: Pick<PortContext, 'signal'>): Promise<AgentReply>
}

/* ---- Hosting provisioning ------------------------------------------ */

export interface HostingSpec {
  prompt: string
  tier: Tier
}

export interface HostingProvisioner {
  provision(spec: HostingSpec, ctx: PortContext): Promise<HostingDeployment>
}

/* ---- Email infrastructure ------------------------------------------ */

export interface DomainAuthSpec {
  /** Sending domain, e.g. mail.example.com. */
  domain: string
  tier: Tier
}

export interface DomainAuthResult {
  dns: DnsRecord[]
  checks: DeliverabilityCheck[]
  spamScore: number
}

export interface TestSendSpec {
  from: string
  subject: string
}

export interface EmailInfrastructure {
  authenticateDomain(spec: DomainAuthSpec, ctx: PortContext): Promise<DomainAuthResult>
  /** Send one test copy of the campaign to the signed-in user. */
  sendTest(spec: TestSendSpec, ctx?: Pick<PortContext, 'signal'>): Promise<{ delivered: boolean }>
}

/* ---- Billing -------------------------------------------------------- */

export interface CheckoutRequest {
  plan: 'pro'
  interval: BillingInterval
}

export type CheckoutResult = { status: 'succeeded'; subscriptionId: string } | { status: 'failed'; reason: string }

export interface BillingGateway {
  createCheckout(request: CheckoutRequest): Promise<CheckoutResult>
}

export interface Services {
  llm: LlmGateway
  hosting: HostingProvisioner
  email: EmailInfrastructure
  billing: BillingGateway
}
