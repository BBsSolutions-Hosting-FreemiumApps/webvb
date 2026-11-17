import { cn } from '../../../../lib/cn'

/** Abstract product "photography": one soft-lit object per product, tinted by its hue. */
export function ProductArt({ hue, variant, className }: { hue: number; variant: number; className?: string }) {
  const bg = `hsl(${hue} 45% 95%)`
  const light = `hsl(${hue} 70% 90%)`
  const mid = `hsl(${hue} 52% 62%)`
  const dark = `hsl(${hue} 48% 40%)`
  const shape = variant % 4

  return (
    <div className={cn('relative aspect-square w-full overflow-hidden', className)} style={{ background: bg }} aria-hidden>
      <div
        className="absolute left-1/2 top-[84%] h-[7%] w-[46%] -translate-x-1/2 rounded-full bg-black/15 blur-md"
        style={{ opacity: shape === 3 ? 0.5 : 1 }}
      />
      {shape === 0 && (
        <div
          className="absolute left-1/2 top-1/2 size-[56%] -translate-x-1/2 -translate-y-[56%] rounded-full"
          style={{ background: `radial-gradient(circle at 32% 28%, ${light}, ${mid} 56%, ${dark})` }}
        />
      )}
      {shape === 1 && (
        <div
          className="absolute left-1/2 top-1/2 h-[64%] w-[38%] -translate-x-1/2 -translate-y-[54%] rounded-full"
          style={{ background: `linear-gradient(100deg, ${light}, ${mid} 50%, ${dark})` }}
        />
      )}
      {shape === 2 && (
        <div
          className="absolute left-1/2 top-1/2 size-[50%] -translate-x-1/2 -translate-y-[56%] rotate-12 rounded-[28%]"
          style={{ background: `linear-gradient(135deg, ${light}, ${mid} 55%, ${dark})` }}
        />
      )}
      {shape === 3 && (
        <div
          className="absolute left-1/2 top-1/2 size-[56%] -translate-x-1/2 -translate-y-[54%] rounded-full"
          style={{
            background: `radial-gradient(circle at 50% 50%, ${bg} 0 34%, transparent 35%), conic-gradient(from 210deg, ${light}, ${mid}, ${dark}, ${mid}, ${light})`,
          }}
        />
      )}
    </div>
  )
}
