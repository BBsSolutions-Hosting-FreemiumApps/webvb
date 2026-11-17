import { motion } from 'framer-motion'

/** Soft pastel light behind the hero. Decorative only. */
export function Aurora() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div
        className="dot-grid absolute inset-0 opacity-60"
        style={{ maskImage: 'radial-gradient(ellipse 70% 60% at 50% 35%, #000 20%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 35%, #000 20%, transparent 75%)' }}
      />
      <motion.div
        className="absolute -left-[10%] top-[-12%] h-[520px] w-[620px] rounded-full bg-[radial-gradient(closest-side,rgba(125,211,252,0.55),transparent)] blur-2xl"
        animate={{ x: [0, 40, 0], y: [0, 24, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -right-[8%] top-[2%] h-[480px] w-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(253,230,138,0.6),transparent)] blur-2xl"
        animate={{ x: [0, -36, 0], y: [0, 30, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute left-[30%] top-[22%] h-[420px] w-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(254,205,211,0.5),transparent)] blur-2xl"
        animate={{ x: [0, 30, 0], y: [0, -20, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-white" />
    </div>
  )
}
