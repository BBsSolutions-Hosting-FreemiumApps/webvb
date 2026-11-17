import type { SandboxResult } from '../types/sandbox'
import { slugify } from './slug'

/** The address shown in the preview's browser bar. */
export function previewUrl(result: SandboxResult | null): string {
  if (!result) return 'preview.oikio.app'
  switch (result.kind) {
    case 'website':
      return `${slugify(result.site.name)}.oikio.app`
    case 'hosting':
      return `${result.deployment.slug}.oikio.app`
    case 'email':
      return `mail.oikio.app/campaigns/${slugify(result.campaign.brand)}`
    case 'ai':
      return `agents.oikio.app/${slugify(result.agent.name)}`
  }
}
