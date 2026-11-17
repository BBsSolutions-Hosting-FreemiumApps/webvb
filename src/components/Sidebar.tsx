/**
 * Sidebar — het zijpaneel van de evenementenkalender.
 *
 * Drie secties onder elkaar:
 *  1. een compacte mini-maandkalender rond `anchor`,
 *  2. de categorielijst met aan/uit-filter, inline bewerken en verwijderen,
 *  3. "Binnenkort": de eerstvolgende verschijningen.
 *
 * Twee verschijningsvormen, bepaald door een `matchMedia`-hook in dit bestand:
 *  - **>= 900px**: een gewone `<aside>` die altijd in beeld staat. `open` en
 *    `onClose` worden dan genegeerd; er is geen overlay en geen sluitknop.
 *  - **< 900px**: een off-canvas paneel dat van links inschuift zodra `open`
 *    true is, met een verduisterende overlay, Escape en een sluitknop — dan is
 *    het een echte `role="dialog"` met `aria-modal` en een focus-trap.
 *
 * Het gesloten paneel blijft in de DOM staan zodat het in- en uitschuiven vloeiend
 * verloopt; `visibility: hidden` in Sidebar.css haalt het uit de tabvolgorde én
 * uit de toegankelijkheidsboom, zodat er geen onzichtbare focusvallen ontstaan.
 *
 * Toegankelijkheid:
 *  - De mini-kalender volgt het ARIA-gridpatroon: `role="grid"` met rijen,
 *    kolomkoppen en dagcellen. Precies één dagcel is tabbaar (roving tabindex);
 *    pijltjestoetsen verplaatsen de focus, Home/End springen naar het begin of
 *    eind van de week, PageUp/PageDown een maand terug of vooruit. Enter of
 *    spatie kiest de dag — pijltjes kiezen dus niets, dat zou de hele app mee
 *    laten navigeren.
 *  - Elke dagcel heeft een volledige naam ("zondag 20 september 2026"), vandaag
 *    krijgt `aria-current="date"` plus een punt onder het cijfer, de gekozen dag
 *    `aria-selected`. Kleur is nooit de enige drager.
 *  - De inline bewerk- en verwijderstanden zijn gewone formulieren binnen de
 *    lijst (geen tweede modal); Escape annuleert ze en de focus keert terug naar
 *    de knop die ze opende.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type {
  CSSProperties,
  ChangeEvent as ReactChangeEvent,
  FocusEvent as ReactFocusEvent,
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
} from 'react'
import type { Category, CategoryId, LocalDate, Occurrence } from '../types'
import {
  WEEKDAY_LABELS_LONG,
  WEEKDAY_LABELS_SHORT,
  addDays,
  addMonths,
  endOfWeek,
  formatDayLong,
  formatDayShort,
  formatMonthYear,
  formatTimeRange,
  isSameDay,
  isSameMonth,
  isToday,
  monthGridDays,
  parseLocal,
  startOfDay,
  startOfWeek,
  toLocalDate,
} from '../lib/date'
import './Sidebar.css'

export interface SidebarProps {
  anchor: Date
  selectedDate: Date
  onSelectDate(date: Date): void
  categories: Category[]
  activeCategoryIds: CategoryId[]
  onToggleCategory(id: CategoryId): void
  onAddCategory(name: string, color: string): void
  onUpdateCategory(id: CategoryId, patch: Partial<Omit<Category, 'id'>>): void
  onDeleteCategory(id: CategoryId): void
  upcoming: Occurrence[]
  onSelectOccurrence(occurrence: Occurrence): void
  open: boolean
  onClose(): void
}

/* ========================================================== Constanten === */

/** Vanaf deze breedte staat de zijbalk vast in beeld. */
const DESKTOP_QUERY = '(min-width: 900px)'

/** Hoeveel verschijningen "Binnenkort" toont. */
const UPCOMING_LIMIT = 8

/** Dagen per rij in het minirooster. */
const DAYS_PER_WEEK = 7

/**
 * Rotatiepalet voor een nieuwe categorie. Mid-tone kleuren die zowel op het
 * lichte als het donkere thema leesbaar zijn; ze horen bij de data, niet bij de
 * design tokens.
 */
const NEW_CATEGORY_COLORS: readonly string[] = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#7c3aed',
  '#ef4444',
  '#0ea5e9',
  '#84cc16',
]

/** Kleur waarop wordt teruggevallen als er geen geldige hexkleur is. */
const FALLBACK_COLOR = '#3b82f6'

/**
 * Elementen die de focus kunnen krijgen, voor de focus-trap van het paneel.
 * Bewust zonder zichtbaarheidscontrole op basis van layout: jsdom kent geen
 * layout en zou dan alles wegfilteren.
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/* ============================================================== Iconen === */

/** Gedeelde attributen: decoratief, meeschalend met de tekstkleur. */
const ICON_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: 'false',
} as const

function IconChevronLeft(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="m15 4.5-7.5 7.5 7.5 7.5" />
    </svg>
  )
}

function IconChevronRight(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="m9 4.5 7.5 7.5L9 19.5" />
    </svg>
  )
}

function IconClose(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </svg>
  )
}

function IconPencil(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M4 20h4.25L19.4 8.85a2.3 2.3 0 0 0-3.25-3.25L5 16.75V20Z" />
      <path d="m14.5 7.25 3.25 3.25" />
    </svg>
  )
}

function IconTrash(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M4.5 6.5h15M9.75 6.5V4.75h4.5V6.5M6.5 6.5l.9 12.1A2 2 0 0 0 9.4 20.5h5.2a2 2 0 0 0 2-1.9l.9-12.1" />
      <path d="M10.5 10.5v6M13.5 10.5v6" />
    </svg>
  )
}

function IconPlus(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function IconRepeat(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M4.5 10.5A5.5 5.5 0 0 1 10 5h9M16 2l3 3-3 3" />
      <path d="M19.5 13.5A5.5 5.5 0 0 1 14 19H5m3 3-3-3 3-3" />
    </svg>
  )
}

/* ============================================================= Helpers === */

/** Een lijst van 42 dagen opdelen in rijen van zeven. */
function weekChunks(days: Date[]): Date[][] {
  const weeks: Date[][] = []
  for (let index = 0; index < days.length; index += DAYS_PER_WEEK) {
    weeks.push(days.slice(index, index + DAYS_PER_WEEK))
  }
  return weeks
}

/** Maandnummer sinds jaar 0, zodat maanden simpel op te tellen zijn. */
function monthIndexOf(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth()
}

/** De eerste dag (00:00) van de maand met dit maandnummer. */
function monthStartFromIndex(index: number): Date {
  const year = Math.floor(index / 12)
  const month = index - year * 12
  const date = new Date()
  // In één aanroep, anders zou een lopende 31e naar de volgende maand rollen.
  date.setFullYear(year, month, 1)
  date.setHours(0, 0, 0, 0)
  return date
}

/**
 * Normaliseert naar `#rrggbb` voor `<input type="color">`, dat niets anders
 * accepteert. Onbruikbare waarden vallen terug op `fallback`.
 */
function normalizeHexColor(value: string | undefined, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const raw = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    const r = raw[1]
    const g = raw[2]
    const b = raw[3]
    if (r === undefined || g === undefined || b === undefined) return fallback
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return fallback
}

/** De voorgestelde kleur voor de zoveelste nieuwe categorie. */
function paletteColorAt(index: number): string {
  const size = NEW_CATEGORY_COLORS.length
  const safeIndex = ((index % size) + size) % size
  return NEW_CATEGORY_COLORS[safeIndex] ?? FALLBACK_COLOR
}

/** De categoriekleur als CSS-variabele; ongeldige waarden worden genegeerd. */
interface ColorStyle extends CSSProperties {
  '--cat-color'?: string
}

function colorStyle(color: string | undefined): ColorStyle {
  const raw = typeof color === 'string' ? color.trim() : ''
  if (raw === '') return {}
  return { '--cat-color': raw }
}

/** `'Vandaag'` | `'Morgen'` | `'20 sep'`. */
function relativeDayLabel(date: Date, now: Date): string {
  if (isSameDay(date, now)) return 'Vandaag'
  if (isSameDay(date, addDays(now, 1))) return 'Morgen'
  return formatDayShort(date)
}

/** Focusbare elementen binnen `root`, in DOM-volgorde. */
function focusableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => {
    if (element.hasAttribute('disabled')) return false
    if (element.getAttribute('aria-hidden') === 'true') return false
    return element.tabIndex >= 0
  })
}

/* ======================================================== matchMedia ===== */

/** `matchMedia` afgeschermd: ontbreekt of gooit in oudere/afgeschermde omgevingen. */
function safeMatchMedia(query: string): MediaQueryList | null {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null
    return window.matchMedia(query)
  } catch {
    return null
  }
}

/**
 * Volgt een mediaquery. De beginwaarde wordt synchroon gelezen, zodat de
 * zijbalk op een breed scherm meteen in zijn vaste vorm verschijnt en er geen
 * paneel-flits optreedt.
 */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => safeMatchMedia(query)?.matches === true)

  useEffect(() => {
    const list = safeMatchMedia(query)
    if (list === null) return undefined

    // De breedte kan gewijzigd zijn tussen de eerste render en dit effect.
    setMatches(list.matches)

    if (
      typeof list.addEventListener !== 'function' ||
      typeof list.removeEventListener !== 'function'
    ) {
      return undefined
    }

    const handleChange = (event: MediaQueryListEvent): void => {
      setMatches(event.matches)
    }

    list.addEventListener('change', handleChange)
    return () => {
      list.removeEventListener('change', handleChange)
    }
  }, [query])

  return matches
}

/* ======================================================= Rijstanden ====== */

/** Welke rij, indien een, in bewerk- of bevestigmodus staat. */
type RowMode =
  | { kind: 'idle' }
  | { kind: 'edit'; id: CategoryId }
  | { kind: 'confirm'; id: CategoryId }

const IDLE_ROW: RowMode = { kind: 'idle' }

/** Welke knop na het sluiten van een inline stand de focus terugkrijgt. */
interface PendingFocus {
  id: string
  action: 'edit' | 'delete' | 'add'
}

/* ========================================================== Component === */

export function Sidebar({
  anchor,
  selectedDate,
  onSelectDate,
  categories,
  activeCategoryIds,
  onToggleCategory,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  upcoming,
  onSelectOccurrence,
  open,
  onClose,
}: SidebarProps): JSX.Element {
  const baseId = useId()
  const captionId = `${baseId}-maand`
  const categoriesId = `${baseId}-categorieen`
  const upcomingId = `${baseId}-binnenkort`
  const panelTitleId = `${baseId}-paneel`
  const editErrorId = `${baseId}-bewerkfout`
  const addErrorId = `${baseId}-toevoegfout`

  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const isPanel = !isDesktop
  const panelOpen = isPanel && open

  /* ------------------------------------------------- mini-maandkalender -- */

  const anchorMonthIndex = monthIndexOf(anchor)
  const [miniMonthIndex, setMiniMonthIndex] = useState<number>(anchorMonthIndex)

  // De mini-kalender heeft een eigen maandstaat, maar springt mee zodra het
  // anker van de app naar een andere maand gaat.
  useEffect(() => {
    setMiniMonthIndex(anchorMonthIndex)
  }, [anchorMonthIndex])

  const miniMonth = useMemo(() => monthStartFromIndex(miniMonthIndex), [miniMonthIndex])
  const gridDays = useMemo(() => monthGridDays(miniMonth), [miniMonth])
  const weeks = useMemo(() => weekChunks(gridDays), [gridDays])
  const gridIsoSet = useMemo(() => new Set(gridDays.map(toLocalDate)), [gridDays])

  const [focusIso, setFocusIso] = useState<LocalDate | null>(null)
  const shouldFocusDayRef = useRef(false)
  const gridRef = useRef<HTMLDivElement | null>(null)

  const now = new Date()
  const todayIso = toLocalDate(now)
  const selectedIso = toLocalDate(selectedDate)

  // Roving tabindex: de laatst gefocuste dag, anders de gekozen dag, anders
  // vandaag, anders de eerste van de getoonde maand.
  let rovingIso = toLocalDate(miniMonth)
  if (focusIso !== null && gridIsoSet.has(focusIso)) rovingIso = focusIso
  else if (gridIsoSet.has(selectedIso)) rovingIso = selectedIso
  else if (gridIsoSet.has(todayIso)) rovingIso = todayIso

  useEffect(() => {
    if (!shouldFocusDayRef.current) return
    shouldFocusDayRef.current = false

    const root = gridRef.current
    if (root === null || focusIso === null) return

    for (const node of root.querySelectorAll<HTMLElement>('[data-date]')) {
      if (node.dataset['date'] === focusIso) {
        node.focus()
        return
      }
    }
  }, [focusIso, miniMonthIndex])

  const handlePreviousMonth = useCallback((): void => {
    setMiniMonthIndex((index) => index - 1)
  }, [])

  const handleNextMonth = useCallback((): void => {
    setMiniMonthIndex((index) => index + 1)
  }, [])

  /** Verplaatst de focus naar `date` en schuift zo nodig naar die maand. */
  const moveFocusToDay = useCallback((date: Date): void => {
    const day = startOfDay(date)
    shouldFocusDayRef.current = true
    setFocusIso(toLocalDate(day))
    setMiniMonthIndex(monthIndexOf(day))
  }, [])

  const handleDayKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
      const iso = event.currentTarget.dataset['date']
      if (iso === undefined) return

      const current = parseLocal(iso)
      if (Number.isNaN(current.getTime())) return

      let next: Date
      switch (event.key) {
        case 'ArrowLeft':
          next = addDays(current, -1)
          break
        case 'ArrowRight':
          next = addDays(current, 1)
          break
        case 'ArrowUp':
          next = addDays(current, -DAYS_PER_WEEK)
          break
        case 'ArrowDown':
          next = addDays(current, DAYS_PER_WEEK)
          break
        case 'Home':
          next = startOfWeek(current)
          break
        case 'End':
          next = endOfWeek(current)
          break
        case 'PageUp':
          next = addMonths(current, -1)
          break
        case 'PageDown':
          next = addMonths(current, 1)
          break
        default:
          return
      }

      // Voorkomt dat het paneel meescrollt bij pijltjes en Page Up/Down.
      event.preventDefault()
      moveFocusToDay(next)
    },
    [moveFocusToDay],
  )

  const handleDayClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>): void => {
      const iso = event.currentTarget.dataset['date']
      if (iso === undefined) return

      const date = parseLocal(iso)
      if (Number.isNaN(date.getTime())) return

      setFocusIso(iso)
      onSelectDate(date)
    },
    [onSelectDate],
  )

  const handleDayFocus = useCallback((event: ReactFocusEvent<HTMLButtonElement>): void => {
    const iso = event.currentTarget.dataset['date']
    if (iso === undefined) return
    setFocusIso(iso)
  }, [])

  /* ------------------------------------------------------- categorieen -- */

  const categorySectionRef = useRef<HTMLElement | null>(null)
  const editNameRef = useRef<HTMLInputElement | null>(null)
  const addNameRef = useRef<HTMLInputElement | null>(null)
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null)

  const [rowMode, setRowMode] = useState<RowMode>(IDLE_ROW)
  const [pendingFocus, setPendingFocus] = useState<PendingFocus | null>(null)

  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState(FALLBACK_COLOR)
  const [editError, setEditError] = useState(false)

  const [adding, setAdding] = useState(false)
  const [paletteIndex, setPaletteIndex] = useState<number>(() => categories.length)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState<string>(() => paletteColorAt(categories.length))
  const [newError, setNewError] = useState(false)

  const activeSet = useMemo(() => new Set(activeCategoryIds), [activeCategoryIds])
  const categoryById = useMemo(() => {
    const map = new Map<CategoryId, Category>()
    for (const category of categories) map.set(category.id, category)
    return map
  }, [categories])

  const activeCount = categories.reduce(
    (total, category) => (activeSet.has(category.id) ? total + 1 : total),
    0,
  )
  const allActive = categories.length > 0 && activeCount === categories.length
  const noneActive = activeCount === 0
  const isLastCategory = categories.length <= 1

  // Focus terugzetten op de knop die de inline stand opende.
  useEffect(() => {
    if (pendingFocus === null) return

    const root = categorySectionRef.current
    if (root !== null) {
      for (const node of root.querySelectorAll<HTMLElement>('[data-cat-action]')) {
        if (
          node.dataset['catAction'] === pendingFocus.action &&
          node.dataset['catId'] === pendingFocus.id
        ) {
          node.focus()
          break
        }
      }
    }

    setPendingFocus(null)
  }, [pendingFocus])

  // Bij het openen van een inline stand gaat de focus naar het eerste
  // bedieningselement daarvan.
  useEffect(() => {
    if (rowMode.kind === 'edit') {
      const input = editNameRef.current
      if (input !== null) {
        input.focus()
        input.select()
      }
      return
    }
    if (rowMode.kind === 'confirm') confirmButtonRef.current?.focus()
  }, [rowMode])

  useEffect(() => {
    if (adding) addNameRef.current?.focus()
  }, [adding])

  const handleShowAll = useCallback((): void => {
    for (const category of categories) {
      if (!activeSet.has(category.id)) onToggleCategory(category.id)
    }
  }, [activeSet, categories, onToggleCategory])

  const handleShowNone = useCallback((): void => {
    for (const category of categories) {
      if (activeSet.has(category.id)) onToggleCategory(category.id)
    }
  }, [activeSet, categories, onToggleCategory])

  const handleToggle = useCallback(
    (event: ReactChangeEvent<HTMLInputElement>): void => {
      const id = event.currentTarget.dataset['catId']
      if (id === undefined) return
      onToggleCategory(id)
    },
    [onToggleCategory],
  )

  const startEdit = useCallback((category: Category): void => {
    setAdding(false)
    setEditName(category.name)
    setEditColor(normalizeHexColor(category.color, FALLBACK_COLOR))
    setEditError(false)
    setRowMode({ kind: 'edit', id: category.id })
  }, [])

  const startConfirm = useCallback((id: CategoryId): void => {
    setAdding(false)
    setRowMode({ kind: 'confirm', id })
  }, [])

  /** Sluit de inline stand en geeft de focus terug aan de openende knop. */
  const closeRow = useCallback((): void => {
    if (rowMode.kind === 'idle') return
    setPendingFocus({ id: rowMode.id, action: rowMode.kind === 'edit' ? 'edit' : 'delete' })
    setRowMode(IDLE_ROW)
  }, [rowMode])

  const handleEditSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>): void => {
      event.preventDefault()
      if (rowMode.kind !== 'edit') return

      const name = editName.trim()
      if (name === '') {
        setEditError(true)
        editNameRef.current?.focus()
        return
      }

      onUpdateCategory(rowMode.id, { name, color: normalizeHexColor(editColor, FALLBACK_COLOR) })
      setPendingFocus({ id: rowMode.id, action: 'edit' })
      setRowMode(IDLE_ROW)
    },
    [editColor, editName, onUpdateCategory, rowMode],
  )

  const handleDeleteConfirm = useCallback(
    (id: CategoryId): void => {
      setRowMode(IDLE_ROW)
      // De rij verdwijnt, dus de focus gaat naar de knop eronder.
      setPendingFocus({ id: '', action: 'add' })
      onDeleteCategory(id)
    },
    [onDeleteCategory],
  )

  const handleRowKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>): void => {
      if (event.key !== 'Escape') return
      // Niet doorgeven aan het paneel: Escape sluit hier alleen de inline stand.
      event.preventDefault()
      event.stopPropagation()
      closeRow()
    },
    [closeRow],
  )

  const openAdd = useCallback((): void => {
    setRowMode(IDLE_ROW)
    setNewName('')
    setNewColor(paletteColorAt(paletteIndex))
    setNewError(false)
    setAdding(true)
  }, [paletteIndex])

  const closeAdd = useCallback((): void => {
    setAdding(false)
    setNewError(false)
    setPendingFocus({ id: '', action: 'add' })
  }, [])

  const handleAddSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>): void => {
      event.preventDefault()

      const name = newName.trim()
      if (name === '') {
        setNewError(true)
        addNameRef.current?.focus()
        return
      }

      onAddCategory(name, normalizeHexColor(newColor, FALLBACK_COLOR))
      setPaletteIndex((index) => index + 1)
      setNewName('')
      setNewError(false)
      setAdding(false)
      setPendingFocus({ id: '', action: 'add' })
    },
    [newColor, newName, onAddCategory],
  )

  const handleAddKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      closeAdd()
    },
    [closeAdd],
  )

  /* ---------------------------------------------------------- binnenkort */

  const visibleUpcoming = useMemo(() => upcoming.slice(0, UPCOMING_LIMIT), [upcoming])

  /* --------------------------------------------------- paneelgedrag ----- */

  const panelRef = useRef<HTMLElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  // Focus naar binnen bij openen, terug naar de opener bij sluiten.
  useEffect(() => {
    if (!panelOpen) return undefined

    const active = document.activeElement
    restoreFocusRef.current = active instanceof HTMLElement ? active : null

    const target = closeButtonRef.current ?? panelRef.current
    target?.focus()

    return () => {
      const trigger = restoreFocusRef.current
      restoreFocusRef.current = null
      if (trigger !== null && trigger.isConnected) trigger.focus()
    }
  }, [panelOpen])

  // De pagina erachter scrollt niet zolang het paneel open staat.
  useEffect(() => {
    if (!panelOpen) return undefined
    if (typeof document === 'undefined') return undefined

    const { body } = document
    const previous = body.style.overflow
    body.style.overflow = 'hidden'

    return () => {
      body.style.overflow = previous
    }
  }, [panelOpen])

  const handlePanelKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>): void => {
      if (!panelOpen) return

      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }

      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (panel === null) return

      const focusable = focusableElements(panel)
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (first === undefined || last === undefined) {
        event.preventDefault()
        panel.focus()
        return
      }

      const active = document.activeElement
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault()
        last.focus()
        return
      }
      if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    },
    [onClose, panelOpen],
  )

  /* -------------------------------------------------------------- render */

  const body = (
    <div className="sidebar__content">
      {/* ------------------------------------------ mini-maandkalender -- */}
      <section className="sidebar__section" aria-labelledby={captionId}>
        <div className="sidebar__mini-head">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={handlePreviousMonth}
            aria-label="Vorige maand"
            title="Vorige maand"
          >
            <IconChevronLeft />
          </button>
          {/* Bewust geen aria-live: dit bijschrift is al de aria-labelledby van
              het mini-raster en de gefocuste dagknop noemt de volledige datum,
              dus een extra aankondiging zou de maand dubbel voorlezen en de
              polite-wachtrij vullen. */}
          <h3 className="sidebar__mini-caption" id={captionId}>
            {formatMonthYear(miniMonth)}
          </h3>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={handleNextMonth}
            aria-label="Volgende maand"
            title="Volgende maand"
          >
            <IconChevronRight />
          </button>
        </div>

        <div className="sidebar__mini-grid" role="grid" aria-labelledby={captionId} ref={gridRef}>
          <div className="sidebar__mini-row" role="row">
            {WEEKDAY_LABELS_SHORT.map((short, index) => (
              <div key={short} role="columnheader" className="sidebar__mini-weekday">
                <span aria-hidden="true">{short}</span>
                <span className="sr-only">{WEEKDAY_LABELS_LONG[index] ?? short}</span>
              </div>
            ))}
          </div>

          {weeks.map((week) => {
            const firstDay = week[0]
            if (firstDay === undefined) return null

            return (
              <div className="sidebar__mini-row" role="row" key={toLocalDate(firstDay)}>
                {week.map((day) => {
                  const iso = toLocalDate(day)
                  const selected = iso === selectedIso
                  const dayIsToday = isToday(day)
                  const className = [
                    'sidebar__day',
                    isSameMonth(day, miniMonth) ? '' : 'sidebar__day--outside',
                    dayIsToday ? 'sidebar__day--today' : '',
                    selected ? 'sidebar__day--selected' : '',
                  ]
                    .filter((part) => part !== '')
                    .join(' ')

                  return (
                    <button
                      key={iso}
                      type="button"
                      role="gridcell"
                      data-date={iso}
                      className={className}
                      tabIndex={iso === rovingIso ? 0 : -1}
                      aria-selected={selected}
                      aria-current={dayIsToday ? 'date' : undefined}
                      aria-label={`${formatDayLong(day)}${dayIsToday ? ', vandaag' : ''}`}
                      onClick={handleDayClick}
                      onFocus={handleDayFocus}
                      onKeyDown={handleDayKeyDown}
                    >
                      <span aria-hidden="true">{day.getDate()}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </section>

      {/* ------------------------------------------------- categorieen -- */}
      <section className="sidebar__section" aria-labelledby={categoriesId} ref={categorySectionRef}>
        <div className="sidebar__section-head">
          <h3 className="sidebar__section-title" id={categoriesId}>
            Categorieën
          </h3>
          <div className="sidebar__section-actions">
            <button
              type="button"
              className="btn btn-ghost sidebar__action"
              onClick={handleShowAll}
              disabled={allActive}
              title="Alle categorieën tonen"
            >
              Alles
            </button>
            <button
              type="button"
              className="btn btn-ghost sidebar__action"
              onClick={handleShowNone}
              disabled={noneActive}
              title="Alle categorieën verbergen"
            >
              Geen
            </button>
          </div>
        </div>

        <ul className="sidebar__cats">
          {categories.map((category) => {
            const editing = rowMode.kind === 'edit' && rowMode.id === category.id
            const confirming = rowMode.kind === 'confirm' && rowMode.id === category.id
            const checked = activeSet.has(category.id)

            if (editing) {
              return (
                <li className="sidebar__cat sidebar__cat--form" key={category.id}>
                  <form
                    className="sidebar__cat-form"
                    onSubmit={handleEditSubmit}
                    onKeyDown={handleRowKeyDown}
                  >
                    <div className="sidebar__cat-form-row">
                      <input
                        ref={editNameRef}
                        type="text"
                        className="input sidebar__cat-input"
                        value={editName}
                        onChange={(event) => {
                          setEditName(event.target.value)
                          setEditError(false)
                        }}
                        aria-label="Naam van de categorie"
                        aria-invalid={editError}
                        aria-describedby={editError ? editErrorId : undefined}
                        maxLength={40}
                      />
                      <input
                        type="color"
                        className="sidebar__color"
                        value={editColor}
                        onChange={(event) => {
                          setEditColor(event.target.value)
                        }}
                        aria-label="Kleur van de categorie"
                        title="Kleur van de categorie"
                      />
                    </div>

                    {editError ? (
                      <p className="field-error" id={editErrorId}>
                        Geef de categorie een naam.
                      </p>
                    ) : null}

                    <div className="sidebar__cat-form-actions">
                      <button type="submit" className="btn btn-primary sidebar__action">
                        Opslaan
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost sidebar__action"
                        onClick={closeRow}
                      >
                        Annuleren
                      </button>
                    </div>
                  </form>
                </li>
              )
            }

            if (confirming) {
              return (
                <li className="sidebar__cat sidebar__cat--form" key={category.id}>
                  <div className="sidebar__cat-confirm" onKeyDown={handleRowKeyDown}>
                    <p className="sidebar__confirm-text">
                      <strong>Zeker weten?</strong> “{category.name}” wordt verwijderd; de
                      evenementen verhuizen naar de eerste categorie.
                    </p>
                    <div className="sidebar__cat-form-actions">
                      <button
                        ref={confirmButtonRef}
                        type="button"
                        className="btn btn-danger sidebar__action"
                        onClick={() => {
                          handleDeleteConfirm(category.id)
                        }}
                      >
                        Verwijderen
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost sidebar__action"
                        onClick={closeRow}
                      >
                        Annuleren
                      </button>
                    </div>
                  </div>
                </li>
              )
            }

            return (
              <li className="sidebar__cat" key={category.id}>
                <label className="sidebar__cat-toggle">
                  <input
                    type="checkbox"
                    className="sidebar__cat-check"
                    data-cat-id={category.id}
                    checked={checked}
                    onChange={handleToggle}
                  />
                  <span
                    className="sidebar__cat-dot"
                    style={colorStyle(category.color)}
                    aria-hidden="true"
                  />
                  <span className="sidebar__cat-name">{category.name}</span>
                </label>

                <button
                  type="button"
                  className="btn btn-ghost btn-icon sidebar__cat-action"
                  data-cat-action="edit"
                  data-cat-id={category.id}
                  onClick={() => {
                    startEdit(category)
                  }}
                  aria-label={`Categorie ${category.name} bewerken`}
                  title="Bewerken"
                >
                  <IconPencil />
                </button>

                <button
                  type="button"
                  className="btn btn-ghost btn-icon sidebar__cat-action"
                  data-cat-action="delete"
                  data-cat-id={category.id}
                  onClick={() => {
                    startConfirm(category.id)
                  }}
                  disabled={isLastCategory}
                  aria-label={`Categorie ${category.name} verwijderen`}
                  title={
                    isLastCategory
                      ? 'De laatste categorie kan niet worden verwijderd'
                      : 'Verwijderen'
                  }
                >
                  <IconTrash />
                </button>
              </li>
            )
          })}
        </ul>

        {adding ? (
          <form className="sidebar__add-form" onSubmit={handleAddSubmit} onKeyDown={handleAddKeyDown}>
            <div className="sidebar__cat-form-row">
              <input
                ref={addNameRef}
                type="text"
                className="input sidebar__cat-input"
                value={newName}
                onChange={(event) => {
                  setNewName(event.target.value)
                  setNewError(false)
                }}
                placeholder="Naam"
                aria-label="Naam van de nieuwe categorie"
                aria-invalid={newError}
                aria-describedby={newError ? addErrorId : undefined}
                maxLength={40}
              />
              <input
                type="color"
                className="sidebar__color"
                value={newColor}
                onChange={(event) => {
                  setNewColor(event.target.value)
                }}
                aria-label="Kleur van de nieuwe categorie"
                title="Kleur van de nieuwe categorie"
              />
            </div>

            {newError ? (
              <p className="field-error" id={addErrorId}>
                Geef de categorie een naam.
              </p>
            ) : null}

            <div className="sidebar__cat-form-actions">
              <button type="submit" className="btn btn-primary sidebar__action">
                Toevoegen
              </button>
              <button type="button" className="btn btn-ghost sidebar__action" onClick={closeAdd}>
                Annuleren
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="btn btn-ghost sidebar__add"
            data-cat-action="add"
            data-cat-id=""
            onClick={openAdd}
          >
            <IconPlus />
            Categorie toevoegen
          </button>
        )}
      </section>

      {/* -------------------------------------------------- binnenkort -- */}
      <section className="sidebar__section" aria-labelledby={upcomingId}>
        <div className="sidebar__section-head">
          <h3 className="sidebar__section-title" id={upcomingId}>
            Binnenkort
          </h3>
        </div>

        {visibleUpcoming.length === 0 ? (
          <p className="sidebar__empty">Geen aankomende evenementen</p>
        ) : (
          <ul className="sidebar__upcoming">
            {visibleUpcoming.map((occurrence) => {
              const category = categoryById.get(occurrence.event.categoryId)
              const time = formatTimeRange(occurrence.start, occurrence.end, occurrence.allDay)
              const labelParts = [
                formatDayLong(occurrence.start),
                time,
                occurrence.event.title,
              ]
              if (category !== undefined) labelParts.push(`categorie ${category.name}`)
              if (occurrence.isRecurring) labelParts.push('herhalend')

              return (
                // `occurrence.key` is per contract al uniek per verschijning;
                // de lijstindex erin mengen zou bij elke minuuttik een nieuwe
                // key geven en de focus uit de knop laten vallen.
                <li key={occurrence.key}>
                  <button
                    type="button"
                    className="sidebar__upcoming-item"
                    style={colorStyle(category?.color)}
                    onClick={() => {
                      onSelectOccurrence(occurrence)
                    }}
                    aria-label={labelParts.join(', ')}
                  >
                    <span className="sidebar__upcoming-bar" aria-hidden="true" />
                    <span className="sidebar__upcoming-body" aria-hidden="true">
                      <span className="sidebar__upcoming-meta">
                        {`${relativeDayLabel(occurrence.start, now)} · ${time}`}
                      </span>
                      <span className="sidebar__upcoming-title">{occurrence.event.title}</span>
                    </span>
                    {occurrence.isRecurring ? (
                      <span className="sidebar__upcoming-repeat" aria-hidden="true">
                        <IconRepeat />
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )

  if (!isPanel) {
    return (
      <aside className="sidebar sidebar--docked" aria-label="Zijbalk">
        {body}
      </aside>
    )
  }

  const layerClassName = ['sidebar-layer', open ? 'sidebar-layer--open' : '']
    .filter((part) => part !== '')
    .join(' ')

  return (
    <div className={layerClassName}>
      <div className="sidebar-layer__overlay" aria-hidden="true" onClick={onClose} />

      <aside
        ref={panelRef}
        className="sidebar sidebar--panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={panelTitleId}
        tabIndex={-1}
        onKeyDown={handlePanelKeyDown}
      >
        <div className="sidebar__panel-head">
          <h2 className="sidebar__panel-title" id={panelTitleId}>
            Kalender
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Zijbalk sluiten"
            title="Sluiten"
          >
            <IconClose />
          </button>
        </div>

        {body}
      </aside>
    </div>
  )
}
