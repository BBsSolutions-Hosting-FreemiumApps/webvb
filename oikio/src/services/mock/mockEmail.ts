import type { DeliverabilityCheck, DnsRecord } from '../../types/sandbox'
import type { DomainAuthResult, EmailInfrastructure } from '../types'
import type { MockRuntime } from './runtime'

export function buildDomainAuth(domain: string, tier: 'freemium' | 'pro'): DomainAuthResult {
  const dns: DnsRecord[] = [
    { type: 'TXT', name: domain, value: 'v=spf1 include:_spf.oikio.mail ~all', note: 'SPF' },
    {
      type: 'TXT',
      name: `oikio._domainkey.${domain}`,
      value: 'v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA…',
      note: 'DKIM',
    },
    { type: 'TXT', name: `_dmarc.${domain}`, value: `v=DMARC1; p=quarantine; rua=mailto:dmarc@${domain}`, note: 'DMARC' },
  ]
  const checks: DeliverabilityCheck[] = [
    { id: 'spf', label: 'SPF', detail: 'Authorised senders published', status: 'pass' },
    { id: 'dkim', label: 'DKIM', detail: '2048-bit key, signature valid', status: 'pass' },
    { id: 'dmarc', label: 'DMARC', detail: 'Policy: quarantine, reports on', status: 'pass' },
    { id: 'links', label: 'Links', detail: 'All 4 links resolve over HTTPS', status: 'pass' },
    {
      id: 'ip',
      label: tier === 'pro' ? 'Dedicated IP' : 'Sending IP',
      detail: tier === 'pro' ? 'Dedicated IP, warm-up scheduled' : 'Shared IP. Pro adds a dedicated, warmed-up IP.',
      status: tier === 'pro' ? 'pass' : 'warn',
    },
  ]
  return { dns, checks, spamScore: 0.4 }
}

export function createMockEmail(rt: MockRuntime): EmailInfrastructure {
  return {
    // TODO: [Agent Instruction] Email infrastructure setup.
    // Register the sending domain with your email provider (SES, Postmark, or Oikio's own MTA), return the
    // SPF/DKIM/DMARC records it generates, and run its real deliverability checks. Poll or webhook for
    // DNS verification and surface the result as `checks`. Never expose provider API keys to the browser.
    async authenticateDomain(spec, ctx) {
      await rt.narrate(ctx, [
        { stage: 'compile', message: `Generating SPF, DKIM and DMARC for ${spec.domain}`, ms: 750 },
      ])
      return buildDomainAuth(spec.domain, spec.tier)
    },

    // TODO: [Agent Instruction] Test send. Call the provider's transactional endpoint with the rendered
    // campaign HTML, addressed to the authenticated user only (never to arbitrary addresses from the
    // client), and resolve once the provider accepts the message.
    async sendTest(_spec, ctx) {
      await rt.wait(1200, ctx?.signal)
      return { delivered: true }
    },
  }
}
