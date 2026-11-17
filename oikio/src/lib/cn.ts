type ClassValue = string | false | null | undefined

/** Tiny className joiner. Keeps the dependency list short. */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ')
}
