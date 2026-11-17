import type { Transition, Variants } from 'framer-motion'

/** Apple-style ease-out: fast start, long soft landing. */
export const EASE_APPLE: [number, number, number, number] = [0.22, 1, 0.36, 1]

export const SPRING: Transition = { type: 'spring', stiffness: 300, damping: 32, mass: 0.9 }
export const SPRING_SOFT: Transition = { type: 'spring', stiffness: 170, damping: 26, mass: 1 }
export const SPRING_SNAP: Transition = { type: 'spring', stiffness: 520, damping: 36 }
/** For shared-layout (layoutId) expansion: heavy enough to feel physical, damped enough not to wobble. */
export const SPRING_LAYOUT: Transition = { type: 'spring', stiffness: 260, damping: 30, mass: 1 }

export const fadeUp: Variants = {
  hidden: { opacity: 0.35, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_APPLE } },
}

export const stagger = (gap = 0.07, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
})
