/**
 * localStorage that never throws. Private windows, blocked site data and sandboxed
 * frames all make the real thing throw or come back empty, so everything falls back
 * to an in-memory map and the app still renders.
 */
export interface KeyValueStore {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

export function createSafeStorage(): KeyValueStore {
  const memory = new Map<string, string>()
  return {
    get(key) {
      try {
        const value = window.localStorage.getItem(key)
        if (value !== null) return value
      } catch {
        /* fall through to memory */
      }
      return memory.get(key) ?? null
    },
    set(key, value) {
      memory.set(key, value)
      try {
        window.localStorage.setItem(key, value)
      } catch {
        /* memory copy is enough */
      }
    },
    remove(key) {
      memory.delete(key)
      try {
        window.localStorage.removeItem(key)
      } catch {
        /* nothing to do */
      }
    },
  }
}
