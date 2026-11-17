import { useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup } from 'framer-motion'
import { SERVICES, SERVICE_BY_ID } from '../../config/services'
import { cn } from '../../lib/cn'
import { scrollToId } from '../../lib/scroll'
import { useSandbox } from '../../state/SandboxContext'
import type { ServiceId } from '../../types/domain'
import { Section, SectionHeading } from '../layout/Section'
import { Reveal } from '../ui/Reveal'
import { ServiceCard } from './ServiceCard'
import { ServiceExpanded } from './ServiceExpanded'

/** Bento layout: two wide cards on the diagonal, two narrow ones opposite. */
const SPAN: Record<ServiceId, string> = {
  hosting: 'md:col-span-2',
  email: '',
  webdesign: '',
  ai: 'md:col-span-2',
}

export function ServicesSection() {
  const [selected, setSelected] = useState<ServiceId | null>(null)
  const { pushService } = useSandbox()
  const scrollAfterExit = useRef(false)

  const push = (id: ServiceId) => {
    pushService(id)
    scrollAfterExit.current = true
    setSelected(null)
  }

  // Wait for the card to settle back into the grid, then glide to the sandbox.
  const onExitComplete = () => {
    if (!scrollAfterExit.current) return
    scrollAfterExit.current = false
    scrollToId('sandbox')
    window.setTimeout(() => document.getElementById('sandbox-prompt')?.focus({ preventScroll: true }), 750)
  }

  const current = selected ? SERVICE_BY_ID[selected] : null

  return (
    <Section id="services">
      <SectionHeading
        eyebrow="Services"
        title="Everything a product runs on."
        subtitle="Four services in one place. Pick a card to see what it does, then send it straight to the sandbox."
      />

      <LayoutGroup>
        <Reveal className="mt-16 grid gap-4 md:grid-cols-3 sm:mt-20">
          {SERVICES.map((service) => (
            <ServiceCard key={service.id} service={service} onOpen={() => setSelected(service.id)} className={cn(SPAN[service.id])} />
          ))}
        </Reveal>

        <AnimatePresence onExitComplete={onExitComplete}>
          {current && (
            <ServiceExpanded key={current.id} service={current} onClose={() => setSelected(null)} onPush={() => push(current.id)} />
          )}
        </AnimatePresence>
      </LayoutGroup>
    </Section>
  )
}
