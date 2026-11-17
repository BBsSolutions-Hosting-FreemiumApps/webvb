/**
 * Kopbalk van de evenementenkalender.
 *
 * Bevat, van links naar rechts: de app-titel, de periodenavigatie
 * (vorige / vandaag / volgende), de periodekop, en rechts het zoekveld, de
 * weergaveschakelaar, de themaschakelaar, import/export en "Nieuw evenement".
 *
 * Toegankelijkheid:
 * - De periodekop is een `aria-live="polite"` regio, zodat een schermlezer de
 *   navigatie volgt zonder dat de focus verspringt.
 * - De weergaveschakelaar volgt het ARIA-tabspatroon: precies één knop heeft
 *   `tabIndex=0` (roving tabindex) en pijltjestoetsen links/rechts (plus
 *   Home/End) verplaatsen focus én selectie.
 * - Het aantal zoekresultaten gaat naar een tweede `aria-live`-regio die altijd
 *   in de DOM staat, zodat wijzigingen ook echt worden voorgelezen.
 * - Elk icoon is decoratief (`aria-hidden`); elke icoonknop heeft een
 *   `aria-label` plus een `title`-tooltip. Onder 900px verdwijnen alleen de
 *   zichtbare labels — de toegankelijke naam blijft staan.
 *
 * De hamburgerknop voor de zijbalk hoort bewust *niet* in dit component: de
 * props in het bouwcontract voorzien er niet in, dus App rendert die zelf.
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { formatRangeHeading } from '../lib/date'
import type { CalendarView, ThemeMode } from '../types'
import './CalendarHeader.css'

/** Id van het paneel waarin App de actieve weergave rendert. */
export const VIEW_PANEL_ID = 'app-weergave'

/**
 * Stabiele, deterministische id van de tabknop van een weergave. App gebruikt
 * dezelfde helper om het tabpaneel met `aria-labelledby` aan de actieve tab te
 * koppelen; `useId` zou per component een andere waarde opleveren.
 */
export function viewTabId(view: CalendarView): string {
  return `app-weergave-tab-${view}`
}

/** Stilte (ms) na de laatste toetsaanslag voordat de teller wordt aangekondigd. */
const COUNT_ANNOUNCE_DELAY_MS = 500

export interface CalendarHeaderProps {
  view: CalendarView
  onViewChange(view: CalendarView): void
  anchor: Date
  onNavigate(direction: -1 | 1): void
  onToday(): void
  query: string
  onQueryChange(query: string): void
  themeMode: ThemeMode
  onThemeModeChange(mode: ThemeMode): void
  onCreate(): void
  onExport(): void
  onImport(file: File): void
  eventCount: number
}

/* ========================================================== Iconen ======= */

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

function IconCalendar(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <rect x="3" y="4.75" width="18" height="16.25" rx="2.5" />
      <path d="M3 10h18M8 2.75v4M16 2.75v4" />
    </svg>
  )
}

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

function IconToday(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.75" fill="currentColor" stroke="none" />
    </svg>
  )
}

function IconSearch(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <circle cx="10.75" cy="10.75" r="6.75" />
      <path d="m15.75 15.75 4.5 4.5" />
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

function IconSun(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <circle cx="12" cy="12" r="4.25" />
      <path d="M12 2.5v2.25M12 19.25v2.25M4.22 4.22l1.6 1.6M18.18 18.18l1.6 1.6M2.5 12h2.25M19.25 12h2.25M4.22 19.78l1.6-1.6M18.18 5.82l1.6-1.6" />
    </svg>
  )
}

function IconMoon(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M20.25 14.4A8.4 8.4 0 0 1 9.6 3.75a8.4 8.4 0 1 0 10.65 10.65Z" />
    </svg>
  )
}

function IconMonitor(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <rect x="2.75" y="4" width="18.5" height="13" rx="2" />
      <path d="M8.5 21h7M12 17v4" />
    </svg>
  )
}

function IconImport(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M12 15.25V3.5M8 7.5l4-4 4 4" />
      <path d="M4 14.75v3.75A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-3.75" />
    </svg>
  )
}

function IconExport(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M12 3.5v11.75M8 11.25l4 4 4-4" />
      <path d="M4 14.75v3.75A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-3.75" />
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

function IconGrid(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9.5h18M9 9.5V21M15 9.5V21M3 15.25h18" />
    </svg>
  )
}

function IconColumns(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9.5h18M9 9.5V21M15 9.5V21" />
    </svg>
  )
}

function IconList(): JSX.Element {
  return (
    <svg {...ICON_PROPS}>
      <path d="M4.25 6.5h.01M4.25 12h.01M4.25 17.5h.01M8.75 6.5h11M8.75 12h11M8.75 17.5h11" />
    </svg>
  )
}

/* ================================================= Tabellen & labels ===== */

interface ViewTab {
  view: CalendarView
  label: string
  description: string
  icon: JSX.Element
}

const VIEW_TABS: readonly ViewTab[] = [
  { view: 'month', label: 'Maand', description: 'Maandweergave', icon: <IconGrid /> },
  { view: 'week', label: 'Week', description: 'Weekweergave', icon: <IconColumns /> },
  { view: 'agenda', label: 'Agenda', description: 'Agendaweergave', icon: <IconList /> },
]

/** Zelfstandig naamwoord voor de periode waarin genavigeerd wordt. */
const PERIOD_NOUN: Record<CalendarView, string> = {
  month: 'maand',
  week: 'week',
  agenda: 'periode',
}

const THEME_LABEL: Record<ThemeMode, string> = {
  light: 'licht',
  dark: 'donker',
  system: 'systeem',
}

/** Rotatie van de themaschakelaar: licht → donker → systeem → licht. */
const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
}

function themeIcon(mode: ThemeMode): JSX.Element {
  switch (mode) {
    case 'light':
      return <IconSun />
    case 'dark':
      return <IconMoon />
    case 'system':
      return <IconMonitor />
    default: {
      const exhaustive: never = mode
      return <IconMonitor key={String(exhaustive)} />
    }
  }
}

/** `'12 evenementen gevonden'`, met correcte enkelvoud- en nulvorm. */
function formatEventCount(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0
  if (safe === 0) return 'Geen evenementen gevonden'
  if (safe === 1) return '1 evenement gevonden'
  return `${safe} evenementen gevonden`
}

/* ====================================================== Component ======== */

export function CalendarHeader({
  view,
  onViewChange,
  anchor,
  onNavigate,
  onToday,
  query,
  onQueryChange,
  themeMode,
  onThemeModeChange,
  onCreate,
  onExport,
  onImport,
  eventCount,
}: CalendarHeaderProps): JSX.Element {
  const baseId = useId()
  const searchId = `${baseId}-zoeken`

  const searchInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const periodNoun = PERIOD_NOUN[view]
  const heading = formatRangeHeading(view, anchor)
  const hasQuery = query.trim().length > 0

  /**
   * Het aantal treffers verandert bij élke toetsaanslag. Zonder vertraging zet
   * een schermlezer twaalf aankondigingen achter elkaar in de wachtrij en
   * overstemt die de tekst die de gebruiker zelf intypt. Pas na een halve
   * seconde stilte komt de tekst in de live-regio te staan.
   */
  const countMessage = hasQuery ? formatEventCount(eventCount) : ''
  const [announcedCount, setAnnouncedCount] = useState('')

  useEffect(() => {
    if (countMessage === '') {
      setAnnouncedCount('')
      return undefined
    }
    const timer = window.setTimeout(() => setAnnouncedCount(countMessage), COUNT_ANNOUNCE_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [countMessage])
  const nextTheme = NEXT_THEME[themeMode]
  const themeLabel = `Thema: ${THEME_LABEL[themeMode]}. Wissel naar ${THEME_LABEL[nextTheme]}`

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>): void => {
      const currentIndex = VIEW_TABS.findIndex((tab) => tab.view === view)
      if (currentIndex < 0) return

      let nextIndex: number
      switch (event.key) {
        case 'ArrowLeft':
          nextIndex = (currentIndex - 1 + VIEW_TABS.length) % VIEW_TABS.length
          break
        case 'ArrowRight':
          nextIndex = (currentIndex + 1) % VIEW_TABS.length
          break
        case 'Home':
          nextIndex = 0
          break
        case 'End':
          nextIndex = VIEW_TABS.length - 1
          break
        default:
          return
      }

      const nextTab = VIEW_TABS[nextIndex]
      if (nextTab === undefined) return

      event.preventDefault()
      onViewChange(nextTab.view)
      // De focus moet de selectie volgen; alle drie de knoppen bestaan al.
      tabRefs.current[nextIndex]?.focus()
    },
    [view, onViewChange],
  )

  const handleClearQuery = useCallback((): void => {
    onQueryChange('')
    searchInputRef.current?.focus()
  }, [onQueryChange])

  const handleImportClick = useCallback((): void => {
    fileInputRef.current?.click()
  }, [])

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      const file = event.target.files?.[0]
      // Leegmaken zodat hetzelfde bestand direct nog eens gekozen kan worden.
      event.target.value = ''
      if (file !== undefined) onImport(file)
    },
    [onImport],
  )

  return (
    <header className="calendar-header">
      <div className="calendar-header__inner">
        <div className="calendar-header__bar">
          <div className="calendar-header__brand">
            <IconCalendar />
            <h1 className="calendar-header__title">Evenementenkalender</h1>
          </div>

          <div className="calendar-header__nav">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => onNavigate(-1)}
              aria-label={`Vorige ${periodNoun}`}
              title={`Vorige ${periodNoun}`}
            >
              <IconChevronLeft />
            </button>
            <button
              type="button"
              className="btn btn-ghost calendar-header__collapsible"
              onClick={onToday}
              aria-label="Ga naar vandaag"
              title="Ga naar vandaag"
            >
              <IconToday />
              <span className="calendar-header__label">Vandaag</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => onNavigate(1)}
              aria-label={`Volgende ${periodNoun}`}
              title={`Volgende ${periodNoun}`}
            >
              <IconChevronRight />
            </button>
          </div>

          <h2 className="calendar-header__heading" aria-live="polite" aria-atomic="true">
            {heading}
          </h2>
        </div>

        <div className="calendar-header__tools">
          <p
            className={`calendar-header__count${
              countMessage === '' ? ' calendar-header__count--empty' : ''
            }`}
          >
            <span aria-hidden="true">{countMessage}</span>
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {announcedCount}
            </span>
          </p>

          <div className="calendar-header__search">
            <label className="sr-only" htmlFor={searchId}>
              Zoeken in evenementen
            </label>
            <div className="calendar-header__search-field">
              <span className="calendar-header__search-icon">
                <IconSearch />
              </span>
              <input
                ref={searchInputRef}
                id={searchId}
                className="input calendar-header__search-input"
                type="search"
                value={query}
                placeholder="Zoek op titel, locatie of omschrijving"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => onQueryChange(event.target.value)}
              />
              {hasQuery ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon calendar-header__search-clear"
                  onClick={handleClearQuery}
                  aria-label="Zoekopdracht wissen"
                  title="Zoekopdracht wissen"
                >
                  <IconClose />
                </button>
              ) : null}
            </div>
          </div>

          <div className="calendar-header__views" role="tablist" aria-label="Weergave">
            {VIEW_TABS.map((tab, index) => {
              const selected = tab.view === view
              return (
                <button
                  key={tab.view}
                  ref={(node) => {
                    tabRefs.current[index] = node
                  }}
                  id={viewTabId(tab.view)}
                  type="button"
                  role="tab"
                  className="btn btn-ghost calendar-header__view-tab"
                  aria-selected={selected}
                  aria-controls={VIEW_PANEL_ID}
                  tabIndex={selected ? 0 : -1}
                  aria-label={tab.description}
                  title={tab.description}
                  onClick={() => onViewChange(tab.view)}
                  onKeyDown={handleTabKeyDown}
                >
                  {tab.icon}
                  <span className="calendar-header__view-label">{tab.label}</span>
                </button>
              )
            })}
          </div>

          <div className="calendar-header__actions">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => onThemeModeChange(nextTheme)}
              aria-label={themeLabel}
              title={themeLabel}
            >
              {themeIcon(themeMode)}
            </button>

            <button
              type="button"
              className="btn calendar-header__collapsible"
              onClick={handleImportClick}
              aria-label="Importeren uit een .ics-bestand"
              title="Importeren uit een .ics-bestand"
            >
              <IconImport />
              <span className="calendar-header__label">Importeren</span>
            </button>
            <input
              ref={fileInputRef}
              className="calendar-header__file"
              type="file"
              accept=".ics,text/calendar"
              tabIndex={-1}
              aria-hidden="true"
              onChange={handleFileChange}
            />

            <button
              type="button"
              className="btn calendar-header__collapsible"
              onClick={onExport}
              aria-label="Exporteren naar een .ics-bestand"
              title="Exporteren naar een .ics-bestand"
            >
              <IconExport />
              <span className="calendar-header__label">Exporteren</span>
            </button>

            <button
              type="button"
              className="btn btn-primary calendar-header__collapsible"
              onClick={onCreate}
              aria-label="Nieuw evenement"
              title="Nieuw evenement"
            >
              <IconPlus />
              <span className="calendar-header__label">Nieuw evenement</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
