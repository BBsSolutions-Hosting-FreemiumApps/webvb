/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // oikio/ is a separate project with its own toolchain (see oikio/README.md).
    exclude: ['**/node_modules/**', '**/dist/**', 'oikio/**'],
  },
})
