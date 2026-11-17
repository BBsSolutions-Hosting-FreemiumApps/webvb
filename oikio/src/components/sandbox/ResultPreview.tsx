import type { SandboxResult } from '../../types/sandbox'
import { AiPreview } from './previews/AiPreview'
import { EmailPreview } from './previews/EmailPreview'
import { HostingPreview } from './previews/HostingPreview'
import { WebsitePreview } from './previews/WebsitePreview'

/** Exhaustive switch: adding a new result kind to the union fails the build until it has a preview. */
export function ResultPreview({ result }: { result: SandboxResult }) {
  switch (result.kind) {
    case 'website':
      return <WebsitePreview result={result} />
    case 'hosting':
      return <HostingPreview result={result} />
    case 'email':
      return <EmailPreview result={result} />
    case 'ai':
      return <AiPreview result={result} />
  }
}
