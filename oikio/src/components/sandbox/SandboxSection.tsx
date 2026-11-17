import { Section, SectionHeading } from '../layout/Section'
import { Reveal } from '../ui/Reveal'
import { TrafficLights } from '../ui/TrafficLights'
import { PreviewPane } from './PreviewPane'
import { PromptPanel } from './PromptPanel'

/** The core feature: a terminal-style prompt on the left, a live interactive preview on the right. */
export function SandboxSection() {
  return (
    <Section id="sandbox" tone="subtle">
      <SectionHeading
        eyebrow="Live sandbox"
        title="Say it. Watch it exist."
        subtitle="Type a request and press Generate. Oikio plans it, builds it and shows you a preview you can click through, restyle and copy from."
      />

      <Reveal className="mt-14 sm:mt-16">
        <div className="overflow-hidden rounded-[28px] bg-white shadow-window ring-1 ring-black/[0.06]">
          <div className="relative flex h-12 items-center justify-between border-b border-zinc-200/80 bg-zinc-50 px-4">
            <TrafficLights />
            <p className="pointer-events-none absolute left-1/2 hidden -translate-x-1/2 font-mono text-xs text-zinc-500 sm:block">
              sandbox.oikio.app
            </p>
            <span className="flex items-center gap-1.5 text-xs text-zinc-500">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
              Mock engine
            </span>
          </div>
          <div className="grid lg:h-[700px] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <PromptPanel />
            <PreviewPane />
          </div>
        </div>
      </Reveal>

      <p className="mx-auto mt-6 max-w-xl text-pretty text-center text-sm leading-relaxed text-zinc-500">
        The engine in this prototype is simulated in your browser. The previews are real, interactive components, and
        every service has a clearly marked seam where the live backend plugs in.
      </p>
    </Section>
  )
}
