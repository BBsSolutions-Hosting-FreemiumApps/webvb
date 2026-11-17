import { useCallback, useEffect, useId, useRef } from 'react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './Modal.css'

export interface ModalProps {
  open: boolean
  title: string
  onClose(): void
  children: ReactNode
  footer?: ReactNode
  /** Breedte-variant. Standaard 'md'. */
  size?: 'sm' | 'md' | 'lg'
}

/**
 * Elementen die de focus kunnen krijgen. Bewust zonder `:not([inert])` en
 * zonder zichtbaarheidscontrole op basis van layout (`offsetParent`,
 * `getBoundingClientRect`), want jsdom kent geen layout en zou dan alles
 * wegfilteren.
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'audio[controls]',
  'video[controls]',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Stapel van open modals. Alleen de bovenste reageert op Escape en houdt de
 * focus gevangen; zo sluit een bevestigingsdialoog bovenop een formulier niet
 * per ongeluk allebei de vensters.
 */
const modalStack: string[] = []

/** Teller zodat geneste modals de scroll-lock niet te vroeg opheffen. */
let scrollLockCount = 0
let previousBodyOverflow = ''

/** Een achtergrondnode plus de attributen die hij vóór het afschermen had. */
interface InertedNode {
  node: HTMLElement
  hadInert: boolean
  previousAriaHidden: string | null
}

/**
 * Haalt alles naast de eigen overlay uit de toegankelijkheidsboom.
 *
 * `aria-modal="true"` alleen is niet genoeg: in browse-/virtuele-cursormodus
 * (NVDA-pijltjes, VoiceOver-rotor, VoiceOver op iOS) kan de gebruiker met de
 * virtuele cursor gewoon uit de dialoog wandelen naar de kopbalk en het
 * maandraster erachter. De focus-trap merkt dat niet, want er wordt niet getabt.
 * `inert` blokkeert dat wel; `aria-hidden` is de terugval voor browsers zonder
 * inert-ondersteuning.
 */
function hideBackground(own: HTMLElement): InertedNode[] {
  const hidden: InertedNode[] = []
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue
    if (child === own || child.contains(own)) continue
    // Een andere, al afgeschermde overlay laten we met rust: die herstelt zelf.
    if (child.hasAttribute('inert') && child.getAttribute('aria-hidden') === 'true') continue

    hidden.push({
      node: child,
      hadInert: child.hasAttribute('inert'),
      previousAriaHidden: child.getAttribute('aria-hidden'),
    })
    child.setAttribute('inert', '')
    child.setAttribute('aria-hidden', 'true')
  }
  return hidden
}

/** Draait `hideBackground` terug, in omgekeerde volgorde. */
function restoreBackground(hidden: InertedNode[]): void {
  for (const entry of [...hidden].reverse()) {
    if (!entry.hadInert) entry.node.removeAttribute('inert')
    if (entry.previousAriaHidden === null) entry.node.removeAttribute('aria-hidden')
    else entry.node.setAttribute('aria-hidden', entry.previousAriaHidden)
  }
}

function lockBodyScroll(): void {
  scrollLockCount += 1
  if (scrollLockCount === 1) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
}

function unlockBodyScroll(): void {
  if (scrollLockCount === 0) return
  scrollLockCount -= 1
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow
    previousBodyOverflow = ''
  }
}

function isFocusable(element: HTMLElement): boolean {
  if (element.hasAttribute('disabled')) return false
  if (element.getAttribute('aria-hidden') === 'true') return false
  if (element.closest('[hidden]') !== null) return false
  return element.tabIndex >= 0
}

function focusableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isFocusable)
}

/**
 * Toegankelijke modal: portal naar `document.body`, focus-trap die rondloopt,
 * Escape sluit, klik op de overlay sluit (klik binnen het paneel niet),
 * de body scrollt niet zolang de modal open staat en bij sluiten keert de
 * focus terug naar het element dat hem had.
 *
 * Een element met `data-autofocus` binnen het paneel krijgt bij openen de
 * focus; anders het eerste focusbare element, anders het paneel zelf.
 */
export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  size = 'md',
}: ModalProps): JSX.Element | null {
  const id = useId()
  const titleId = `${id}-titel`
  const panelRef = useRef<HTMLDivElement | null>(null)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  /** Begon de muisdruk op de overlay zelf? Voorkomt sluiten na slepen. */
  const pressedOverlayRef = useRef(true)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Registratie in de stapel, scroll-lock, afschermen van de achtergrond en
  // focusherstel. Bewust één effect: de trigger wordt onthouden vóórdat de
  // achtergrond `inert` wordt (anders zou de browser de focus al hebben
  // weggehaald) en de achtergrond komt terug vóórdat de focus erheen gaat.
  useEffect(() => {
    if (!open) return undefined

    const active = document.activeElement
    previousFocusRef.current = active instanceof HTMLElement ? active : null

    modalStack.push(id)
    lockBodyScroll()

    const overlay = overlayRef.current
    const hidden = overlay === null ? [] : hideBackground(overlay)

    return () => {
      restoreBackground(hidden)

      const index = modalStack.lastIndexOf(id)
      if (index !== -1) modalStack.splice(index, 1)
      unlockBodyScroll()

      const trigger = previousFocusRef.current
      previousFocusRef.current = null
      if (trigger !== null && trigger.isConnected) {
        trigger.focus()
      }
    }
  }, [open, id])

  // Beginfocus binnen het paneel.
  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (panel === null) return

    const preferred = panel.querySelector<HTMLElement>('[data-autofocus]')
    if (preferred !== null && isFocusable(preferred)) {
      preferred.focus()
      return
    }

    const first = focusableElements(panel)[0]
    if (first !== undefined) first.focus()
    else panel.focus()
  }, [open])

  // Escape sluit; Tab en Shift+Tab lopen rond binnen het paneel.
  useEffect(() => {
    if (!open) return undefined

    function handleKeyDown(event: KeyboardEvent): void {
      if (modalStack[modalStack.length - 1] !== id) return

      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (panel === null) return

      const items = focusableElements(panel)
      const first = items[0]
      const last = items[items.length - 1]
      if (first === undefined || last === undefined) {
        event.preventDefault()
        panel.focus()
        return
      }

      const current = document.activeElement
      const inside = current instanceof HTMLElement && panel.contains(current)

      if (!inside) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
        return
      }

      if (event.shiftKey && (current === first || current === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && current === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open, id])

  const handleOverlayMouseDown = useCallback((event: ReactMouseEvent<HTMLDivElement>): void => {
    pressedOverlayRef.current = event.target === event.currentTarget
  }, [])

  const handleOverlayClick = useCallback((event: ReactMouseEvent<HTMLDivElement>): void => {
    const startedOnOverlay = pressedOverlayRef.current
    pressedOverlayRef.current = true
    if (!startedOnOverlay) return
    if (event.target !== event.currentTarget) return
    onCloseRef.current()
  }, [])

  if (!open) return null
  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      ref={overlayRef}
      className="modal-overlay"
      onMouseDown={handleOverlayMouseDown}
      onClick={handleOverlayClick}
    >
      <div
        ref={panelRef}
        className={`modal-panel modal-panel--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="modal-header">
          <h2 className="modal-title" id={titleId}>
            {title}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon modal-close"
            onClick={onClose}
            aria-label="Sluiten"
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
        </header>

        <div className="modal-body">{children}</div>

        {footer === undefined || footer === null ? null : (
          <footer className="modal-footer">{footer}</footer>
        )}
      </div>
    </div>,
    document.body,
  )
}
