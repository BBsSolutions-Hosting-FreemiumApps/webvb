import type { ServiceId } from '../../types/domain'

/**
 * One quiet accent per service. Full class strings (not interpolated) so Tailwind can see them.
 * Accent colour is only ever used as a tint behind an icon or a tag, never as a large fill.
 */
export interface ServiceAccent {
  tile: string
  text: string
  chip: string
  glow: string
  bar: string
}

export const SERVICE_ACCENTS: Record<ServiceId, ServiceAccent> = {
  hosting: {
    tile: 'bg-sky-50 text-sky-600',
    text: 'text-sky-700',
    chip: 'bg-sky-50 text-sky-700 ring-sky-100',
    glow: 'from-sky-100/80',
    bar: 'bg-sky-400',
  },
  email: {
    tile: 'bg-amber-50 text-amber-600',
    text: 'text-amber-700',
    chip: 'bg-amber-50 text-amber-800 ring-amber-100',
    glow: 'from-amber-100/80',
    bar: 'bg-amber-400',
  },
  webdesign: {
    tile: 'bg-rose-50 text-rose-500',
    text: 'text-rose-700',
    chip: 'bg-rose-50 text-rose-700 ring-rose-100',
    glow: 'from-rose-100/80',
    bar: 'bg-rose-400',
  },
  ai: {
    tile: 'bg-emerald-50 text-emerald-600',
    text: 'text-emerald-700',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    glow: 'from-emerald-100/80',
    bar: 'bg-emerald-400',
  },
}
