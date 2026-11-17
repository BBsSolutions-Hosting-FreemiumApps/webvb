import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { EASE_APPLE } from '../../lib/motion'

/**
 * Scroll-in fade/rise. The resting state is always readable (opacity never starts at 0), so a page
 * that is captured or printed without scrolling still shows its content.
 */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0.35, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.8, ease: EASE_APPLE, delay }}
    >
      {children}
    </motion.div>
  )
}
