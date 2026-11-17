import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { Services } from './types'
import { createServices } from './createServices'

const ServicesContext = createContext<Services | null>(null)

export function ServicesProvider({ services, children }: { services?: Services; children: ReactNode }) {
  const value = useMemo(() => services ?? createServices(), [services])
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>
}

export function useServices(): Services {
  const ctx = useContext(ServicesContext)
  if (!ctx) throw new Error('useServices must be used inside <ServicesProvider>')
  return ctx
}
