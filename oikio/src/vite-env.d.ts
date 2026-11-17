/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OIKIO_BACKEND?: 'mock' | 'live'
  readonly VITE_OIKIO_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
