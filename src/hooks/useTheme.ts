/**
 * Themakeuze: licht, donker of "volg het systeem".
 *
 * De keuze staat in `localStorage` zodat hij een herlaadbeurt overleeft, en
 * het feitelijk toegepaste thema komt als `data-theme` op `<html>` te staan —
 * daar hangen de tokens in `styles/tokens.css` aan.
 *
 * Alles wat buiten React ligt kan ontbreken of gooien: `localStorage` is in
 * privénavigatie geblokkeerd, `matchMedia` bestaat niet in elke testomgeving
 * en oudere browsers kennen `addEventListener` op een `MediaQueryList` niet.
 * Elke toegang is daarom afgeschermd; valt er iets weg, dan draait de hook
 * gewoon door met het lichte thema.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ThemeMode } from '../types'

/** Sleutel waaronder de themakeuze wordt onthouden. */
const THEME_STORAGE_KEY = 'evenementenkalender.theme'

/** Mediaquery die vertelt of het systeem om een donker thema vraagt. */
const DARK_QUERY = '(prefers-color-scheme: dark)'

const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system']

/** Het thema dat daadwerkelijk op de pagina staat. */
type ResolvedTheme = 'light' | 'dark'

interface UseThemeResult {
  mode: ThemeMode
  setMode(m: ThemeMode): void
  resolved: ResolvedTheme
}

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && THEME_MODES.some((mode) => mode === value)
}

/** De opgeslagen keuze, of `'system'` als er niets bruikbaars staat. */
function readStoredMode(): ThemeMode {
  try {
    if (typeof localStorage === 'undefined') return 'system'
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    return isThemeMode(raw) ? raw : 'system'
  } catch {
    // Geblokkeerde opslag: val terug op de systeemvoorkeur.
    return 'system'
  }
}

function writeStoredMode(mode: ThemeMode): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // Niet kunnen onthouden mag de themawissel niet tegenhouden.
  }
}

/** De `MediaQueryList` voor donkere modus, of `null` als `matchMedia` ontbreekt. */
function darkMediaQuery(): MediaQueryList | null {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null
    return window.matchMedia(DARK_QUERY)
  } catch {
    return null
  }
}

function systemPrefersDark(): boolean {
  return darkMediaQuery()?.matches === true
}

function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  if (mode === 'system') return prefersDark ? 'dark' : 'light'
  return mode
}

export function useTheme(): UseThemeResult {
  const [mode, setModeState] = useState<ThemeMode>(readStoredMode)
  const [prefersDark, setPrefersDark] = useState<boolean>(systemPrefersDark)

  // Alleen in de stand 'system' hoeft de systeemvoorkeur gevolgd te worden.
  // Bij het aanhaken wordt de waarde eerst gelijkgetrokken, want hij kan
  // veranderd zijn terwijl het thema vastgezet stond.
  useEffect(() => {
    if (mode !== 'system') return

    const query = darkMediaQuery()
    if (query === null) return

    setPrefersDark(query.matches)

    if (typeof query.addEventListener !== 'function' || typeof query.removeEventListener !== 'function') {
      return
    }

    const handleChange = (event: MediaQueryListEvent): void => {
      setPrefersDark(event.matches)
    }

    query.addEventListener('change', handleChange)
    return () => {
      query.removeEventListener('change', handleChange)
    }
  }, [mode])

  const resolved = resolveTheme(mode, prefersDark)

  useEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (root === null) return

    root.setAttribute('data-theme', resolved)
    // Laat ook de browser zelf (scrollbars, formuliercontrols) meekleuren.
    root.style.colorScheme = resolved
  }, [resolved])

  const setMode = useCallback((next: ThemeMode): void => {
    setModeState(next)
    writeStoredMode(next)
  }, [])

  return useMemo<UseThemeResult>(() => ({ mode, setMode, resolved }), [mode, setMode, resolved])
}
