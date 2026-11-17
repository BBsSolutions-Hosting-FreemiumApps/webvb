/** Deterministic helpers so the mocks give the same answer for the same prompt. */

export function hashString(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export function pick<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length] as T
}

export function hex(seed: number, length: number): string {
  let out = ''
  let s = seed || 1
  while (out.length < length) {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d)
    s = Math.imul(s ^ (s >>> 12), 0x297a2d39)
    s ^= s >>> 15
    out += (s >>> 0).toString(16).padStart(8, '0')
  }
  return out.slice(0, length)
}
