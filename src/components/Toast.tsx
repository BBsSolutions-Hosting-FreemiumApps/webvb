import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './Toast.css'

export interface ToastProps {
  message: string | null
  onDismiss(): void
}

/** Zichtbaarheidsduur van een melding. */
const TOAST_DURATION_MS = 4000

/**
 * Meldingsstrook rechtsonder. De `aria-live`-regio staat altijd in de DOM —
 * ook zonder melding — want een regio die pas mét tekst verschijnt, wordt door
 * veel schermlezers niet voorgelezen.
 *
 * De timer van 4 seconden start opnieuw zodra het bericht verandert en staat
 * stil zolang de muis erboven hangt of er focus in zit (WCAG 2.2.1). Die pauze
 * is aan het bericht gekoppeld, dus een volgend bericht begint altijd weer te
 * tellen.
 */
export function Toast({ message, onDismiss }: ToastProps): JSX.Element | null {
  const [pausedFor, setPausedFor] = useState<string | null>(null)
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  const visible = message !== null && message.length > 0
  const paused = visible && pausedFor === message

  useEffect(() => {
    if (message === null || message.length === 0) return undefined
    if (pausedFor === message) return undefined

    const timer = window.setTimeout(() => {
      onDismissRef.current()
    }, TOAST_DURATION_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [message, pausedFor])

  const pause = useCallback((): void => {
    setPausedFor(message)
  }, [message])

  const resume = useCallback((): void => {
    setPausedFor(null)
  }, [])

  const handleDismiss = useCallback((): void => {
    setPausedFor(null)
    onDismissRef.current()
  }, [])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
      {visible ? (
        <div
          className={paused ? 'toast toast--paused' : 'toast'}
          onMouseEnter={pause}
          onMouseLeave={resume}
          onFocus={pause}
          onBlur={resume}
        >
          <p className="toast__message">{message}</p>
          <button
            type="button"
            className="btn btn-ghost btn-icon toast__close"
            onClick={handleDismiss}
            aria-label="Melding sluiten"
          >
            <svg
              viewBox="0 0 20 20"
              aria-hidden="true"
              focusable="false"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            >
              <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>,
    document.body,
  )
}
