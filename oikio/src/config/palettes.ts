/** Accent palettes the generated storefront can be restyled with, live, in the preview. */
export interface SitePalette {
  id: string
  label: string
  primary: string
  /** Readable text on `primary`. */
  onPrimary: string
  soft: string
  tint: string
}

export const SITE_PALETTES: SitePalette[] = [
  { id: 'graphite', label: 'Graphite', primary: '#1d1d1f', onPrimary: '#ffffff', soft: '#f5f5f7', tint: '#e8e8ed' },
  { id: 'azure', label: 'Azure', primary: '#0b63c9', onPrimary: '#ffffff', soft: '#eef5fd', tint: '#d6e7fa' },
  { id: 'forest', label: 'Forest', primary: '#1f6b4a', onPrimary: '#ffffff', soft: '#eef6f1', tint: '#d5eadc' },
  { id: 'terracotta', label: 'Terracotta', primary: '#b4472a', onPrimary: '#ffffff', soft: '#fbf0ec', tint: '#f4d9cf' },
  { id: 'plum', label: 'Plum', primary: '#7a2f6b', onPrimary: '#ffffff', soft: '#f8eef6', tint: '#ecd3e7' },
]

export const PALETTE_BY_ID: Record<string, SitePalette> = Object.fromEntries(SITE_PALETTES.map((p) => [p.id, p]))
