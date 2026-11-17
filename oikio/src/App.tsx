import { MotionConfig } from 'framer-motion'
import { AppProviders, type AppProvidersProps } from './AppProviders'
import { Hero } from './components/hero/Hero'
import { Footer } from './components/layout/Footer'
import { Navbar } from './components/layout/Navbar'
import { SandboxSection } from './components/sandbox/SandboxSection'
import { ServicesSection } from './components/services/ServicesSection'
import { UpgradeModal } from './components/upgrade/UpgradeModal'
import { UpgradeNudge } from './components/upgrade/UpgradeNudge'
import { UpgradeSection } from './components/upgrade/UpgradeSection'

/** Page order is the product story: promise, proof (sandbox), breadth (services), path forward (upgrade). */
export default function App({ services, store }: Omit<AppProvidersProps, 'children'> = {}) {
  return (
    // `user` honours the OS reduced-motion setting by turning off transform and layout animations.
    <MotionConfig reducedMotion="user">
      <AppProviders services={services} store={store}>
        <Navbar />
        <main>
          <Hero />
          <SandboxSection />
          <ServicesSection />
          <UpgradeSection />
        </main>
        <Footer />
        <UpgradeModal />
        <UpgradeNudge />
      </AppProviders>
    </MotionConfig>
  )
}
