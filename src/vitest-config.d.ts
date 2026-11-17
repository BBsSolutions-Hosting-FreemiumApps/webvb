/**
 * Vitest 2 levert zijn eigen `declare module 'vite'` mee, maar die augmentatie
 * hangt aan de vite-kopie die in `node_modules/vitest/node_modules/vite` staat
 * (vite 5). `vite.config.ts` importeert de vite 6 uit de projectroot, waardoor
 * het `test`-blok daar als onbekende property zou gelden. Deze augmentatie hangt
 * aan diezelfde vite 6 en herstelt dat.
 */
import type { InlineConfig } from 'vitest/node'

declare module 'vite' {
  interface UserConfig {
    /** Configuratie voor Vitest. */
    test?: InlineConfig
  }
}
