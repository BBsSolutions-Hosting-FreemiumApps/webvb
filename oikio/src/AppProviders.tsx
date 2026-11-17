import type { ReactNode } from 'react'
import type { KeyValueStore } from './lib/storage'
import type { Services } from './services/types'
import { ServicesProvider } from './services/ServicesContext'
import { EntitlementProvider } from './state/EntitlementContext'
import { SandboxProvider } from './state/SandboxContext'
import { UiProvider } from './state/UiContext'

/**
 * Composition root for everything stateful. Order matters: SandboxProvider reads the three above it.
 * Tests (and agents) can mount the real app with fakes by passing `services` or a different `store`.
 */
export interface AppProvidersProps {
  children: ReactNode
  /** Replace the backend adapters. Defaults to `createServices()`. */
  services?: Services
  /** Replace where the Freemium counter is persisted. Defaults to localStorage with a memory fallback. */
  store?: KeyValueStore
}

export function AppProviders({ children, services, store }: AppProvidersProps) {
  return (
    <ServicesProvider services={services}>
      <EntitlementProvider store={store}>
        <UiProvider>
          <SandboxProvider>{children}</SandboxProvider>
        </UiProvider>
      </EntitlementProvider>
    </ServicesProvider>
  )
}
