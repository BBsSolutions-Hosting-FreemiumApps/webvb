/**
 * Applicatieschil van de evenementenkalender.
 *
 * Dit bestand bevat geen kalenderlogica — die zit in `lib/` — maar knoopt de
 * onderdelen aan elkaar:
 *
 *  - het beheert de weergavestaat (weergave, anker, geselecteerde dag,
 *    zoekopdracht, actieve categorieën, zijbalk, dialoog, melding);
 *  - het leidt uit weergave + anker het zichtbare venster af en vraagt
 *    daarvoor precies één keer de verschijningen op;
 *  - het vertaalt de callbacks van de componenten naar mutaties op
 *    `useEvents()` en naar meldingen in de `aria-live`-regio van `Toast`.
 *
 * Tijdsconventies volgen `types.ts`: alles is lokale wandkloktijd, de week
 * begint op maandag en alle datumrekenkunde loopt via `lib/date`.
 *
 * Het anker en de geselecteerde dag staan als tijdstempel (`number`) in de
 * staat en worden per render tot een `Date` gememoïseerd. Zo blijft de
 * referentie stabiel zolang de waarde niet verandert, wat nodig is voor de
 * `useMemo`-afhankelijkheden hieronder en voor de handtekening-guard in
 * `EventDialog`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AgendaView } from './components/AgendaView'
import { CalendarHeader, VIEW_PANEL_ID, viewTabId } from './components/CalendarHeader'
import { EventDialog } from './components/EventDialog'
import { Modal } from './components/Modal'
import { MonthView } from './components/MonthView'
import { Sidebar } from './components/Sidebar'
import { Toast } from './components/Toast'
import { WeekView } from './components/WeekView'
import { useEvents } from './hooks/useEvents'
import { useTheme } from './hooks/useTheme'
import {
  addDays,
  addMinutes,
  addMonths,
  addWeeks,
  endOfDay,
  endOfMonth,
  endOfWeek,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from './lib/date'
import { downloadIcs, eventsToIcs, icsToEvents } from './lib/ics'
import { occurrencesInRange } from './lib/occurrences'
import type { OccurrenceFilter } from './lib/occurrences'
import type {
  CalendarEvent,
  CalendarView,
  CategoryId,
  EventDraft,
  LocalDate,
  Occurrence,
} from './types'
import './App.css'

/* ========================================================================== */
/* Constanten                                                                 */
/* ========================================================================== */

/** Lengte van het agendavenster in kalenderdagen (gelijk aan AgendaView). */
const AGENDA_DAYS = 60

/** Stapgrootte van de vorige/volgende-knoppen in de agendaweergave. */
const AGENDA_STEP_DAYS = 30

/** Venster van de lijst "Binnenkort" in de zijbalk. */
const UPCOMING_DAYS = 30

/** Hoeveel verschijningen er maximaal aan de zijbalk worden doorgegeven. */
const UPCOMING_LIMIT = 8

/** Voorgestelde begintijd wanneer er alleen een dag bekend is. */
const DEFAULT_START_HOUR = 9

/** Hoe vaak "nu" wordt bijgewerkt (voor "Binnenkort" en de nu-lijn). */
const NOW_TICK_MS = 60_000

/** Bestandsnaam van de export. */
const EXPORT_FILENAME = 'evenementenkalender.ics'

/** Eén gedeelde lege lijst, zodat een leeg resultaat referentiestabiel is. */
const EMPTY_OCCURRENCES: Occurrence[] = []

/** Label van de ongedaan-maken-sneltoets, afhankelijk van het platform. */
const UNDO_SHORTCUT_LABEL =
  typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.userAgent)
    ? 'Cmd+Z'
    : 'Ctrl+Z'

/** Selector waarmee de sneltoets `/` het zoekveld in de kopbalk opzoekt. */
const SEARCH_INPUT_SELECTOR = '.calendar-header__search-input'

/** Overzicht dat in het sneltoetsenvenster wordt getoond. */
const SHORTCUTS: ReadonlyArray<{ keys: string; description: string }> = [
  { keys: 'M', description: 'Maandweergave' },
  { keys: 'W', description: 'Weekweergave' },
  { keys: 'A', description: 'Agendaweergave' },
  { keys: 'T', description: 'Ga naar vandaag' },
  { keys: 'N', description: 'Nieuw evenement' },
  { keys: '/', description: 'Zoekveld focussen' },
  { keys: UNDO_SHORTCUT_LABEL, description: 'Laatste wijziging ongedaan maken' },
  { keys: '?', description: 'Dit overzicht tonen' },
  { keys: 'Esc', description: 'Venster sluiten' },
  { keys: '← → ↑ ↓', description: 'Door de dagen van het maandraster lopen' },
  { keys: 'PageUp / PageDown', description: 'Maand terug of vooruit in het maandraster' },
  { keys: 'Home / End', description: 'Begin of eind van de week in het maandraster' },
]

/* ========================================================================== */
/* Hulpfuncties                                                               */
/* ========================================================================== */

/** Staat de focus in een veld waar losse lettertoetsen gewoon tekst zijn? */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/**
 * Een bruikbaar starttijdstip voor een nieuw evenement.
 *
 * Komt de datum uit het maandraster, de agenda of de kopbalk, dan staat de tijd
 * op middernacht; dat is zelden bedoeld als begintijd. In dat geval wordt er
 * 09:00 van gemaakt. De weekweergave levert wél een echte tijd en gaat daarom
 * langs `withTime`.
 */
function suggestedStart(date: Date, withTime: boolean): Date {
  const time = date.getTime()
  const base = Number.isNaN(time) ? new Date() : new Date(time)
  if (withTime) return base
  return addMinutes(startOfDay(base), DEFAULT_START_HOUR * 60)
}

/** `'geen evenementen'` | `'1 evenement'` | `'7 evenementen'`. */
function countLabel(count: number): string {
  if (count <= 0) return 'geen evenementen'
  if (count === 1) return '1 evenement'
  return `${count} evenementen`
}

/* ========================================================================== */
/* Dialoogstaat                                                               */
/* ========================================================================== */

interface DialogState {
  open: boolean
  /** Het te bewerken evenement, of `undefined` bij een nieuw evenement. */
  event: CalendarEvent | undefined
  /** Voorgestelde start, als tijdstempel zodat de `Date` stabiel blijft. */
  initialTime: number
  /** Gevuld wanneer er op één verschijning van een reeks is geklikt. */
  occurrenceDate: LocalDate | undefined
}

function closedDialog(initialTime: number): DialogState {
  return { open: false, event: undefined, initialTime, occurrenceDate: undefined }
}

/* ========================================================================== */
/* Component                                                                  */
/* ========================================================================== */

export function App(): JSX.Element {
  const {
    events,
    categories,
    addEvent,
    updateEvent,
    deleteEvent,
    deleteOccurrence,
    addCategory,
    updateCategory,
    deleteCategory,
    replaceAll,
    undo,
    canUndo,
  } = useEvents()

  const theme = useTheme()

  /* ----------------------------------------------------- weergavestaat -- */

  const [view, setView] = useState<CalendarView>('month')
  const [anchorTime, setAnchorTime] = useState<number>(() => startOfDay(new Date()).getTime())
  const [selectedTime, setSelectedTime] = useState<number>(() => startOfDay(new Date()).getTime())
  const [query, setQuery] = useState<string>('')
  const [activeCategoryIds, setActiveCategoryIds] = useState<CategoryId[]>(() =>
    categories.map((category) => category.id),
  )
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false)
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false)
  const [toast, setToast] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(() =>
    closedDialog(suggestedStart(new Date(), false).getTime()),
  )

  const anchor = useMemo(() => new Date(anchorTime), [anchorTime])
  const selectedDate = useMemo(() => new Date(selectedTime), [selectedTime])
  const dialogInitialDate = useMemo(() => new Date(dialog.initialTime), [dialog.initialTime])

  /** Staat er een modaal venster open? Zo ja, dan zwijgen de sneltoetsen. */
  const modalOpen = dialog.open || shortcutsOpen

  /* ------------------------------------------------------------ meldingen */

  const showToast = useCallback((message: string): void => {
    setToast(message)
  }, [])

  const dismissToast = useCallback((): void => {
    setToast(null)
  }, [])

  /* --------------------------------------------------- categoriefilter --- */

  // De ids die bij de vorige synchronisatie bekend waren. Nieuwe categorieën
  // komen er automatisch actief bij; verwijderde vallen eruit.
  const knownCategoryIdsRef = useRef<CategoryId[]>(categories.map((category) => category.id))

  useEffect(() => {
    const currentIds = categories.map((category) => category.id)
    const known = knownCategoryIdsRef.current
    const added = currentIds.filter((id) => !known.includes(id))
    knownCategoryIdsRef.current = currentIds

    setActiveCategoryIds((previous) => {
      const kept = previous.filter((id) => currentIds.includes(id))
      const next = kept.concat(added.filter((id) => !kept.includes(id)))
      const unchanged =
        next.length === previous.length && next.every((id, index) => id === previous[index])
      return unchanged ? previous : next
    })
  }, [categories])

  const handleToggleCategory = useCallback((id: CategoryId): void => {
    setActiveCategoryIds((previous) =>
      previous.includes(id) ? previous.filter((other) => other !== id) : previous.concat(id),
    )
  }, [])

  /* --------------------------------------------------- zichtbaar venster - */

  const range = useMemo((): { from: Date; to: Date } => {
    switch (view) {
      case 'week':
        return { from: startOfWeek(anchor), to: endOfWeek(anchor) }
      case 'agenda': {
        const from = startOfDay(anchor)
        return { from, to: endOfDay(addDays(from, AGENDA_DAYS - 1)) }
      }
      case 'month':
      default:
        return { from: startOfWeek(startOfMonth(anchor)), to: endOfWeek(endOfMonth(anchor)) }
    }
  }, [view, anchor])

  const filter = useMemo(
    (): OccurrenceFilter => ({ query, categoryIds: activeCategoryIds }),
    [query, activeCategoryIds],
  )

  // Geen enkele categorie actief betekent "toon niets". `occurrencesInRange`
  // vat een lege `categoryIds` juist op als "filter niets weg", dus die stand
  // wordt hier afgevangen in plaats van doorgegeven.
  const occurrences = useMemo((): Occurrence[] => {
    if (activeCategoryIds.length === 0) return EMPTY_OCCURRENCES
    return occurrencesInRange(events, range.from, range.to, filter)
  }, [events, range, filter, activeCategoryIds])

  /* ------------------------------------------------------------ binnenkort */

  const [nowTime, setNowTime] = useState<number>(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowTime(Date.now())
    }, NOW_TICK_MS)
    return () => {
      window.clearInterval(id)
    }
  }, [])

  const upcoming = useMemo((): Occurrence[] => {
    if (activeCategoryIds.length === 0) return EMPTY_OCCURRENCES
    const from = new Date(nowTime)
    const to = endOfDay(addDays(from, UPCOMING_DAYS - 1))
    return occurrencesInRange(events, from, to, { categoryIds: activeCategoryIds }).slice(
      0,
      UPCOMING_LIMIT,
    )
  }, [events, nowTime, activeCategoryIds])

  /* ------------------------------------------------------------- navigatie */

  const handleNavigate = useCallback(
    (direction: -1 | 1): void => {
      setAnchorTime((previous) => {
        const current = new Date(previous)
        switch (view) {
          case 'week':
            return addWeeks(current, direction).getTime()
          case 'agenda':
            return addDays(current, direction * AGENDA_STEP_DAYS).getTime()
          case 'month':
          default:
            return addMonths(current, direction).getTime()
        }
      })
    },
    [view],
  )

  const handleToday = useCallback((): void => {
    const today = startOfDay(new Date()).getTime()
    setAnchorTime(today)
    setSelectedTime(today)
  }, [])

  /**
   * Een dag selecteren. Het anker schuift alleen mee wanneer de gekozen dag
   * buiten het zichtbare venster valt — anders zou elke pijltjestoets in het
   * maandraster de hele weergave laten verspringen.
   */
  const handleSelectDate = useCallback(
    (date: Date): void => {
      const day = startOfDay(date)
      if (Number.isNaN(day.getTime())) return
      setSelectedTime(day.getTime())

      setAnchorTime((previous) => {
        const current = new Date(previous)
        switch (view) {
          case 'week':
            return isSameDay(startOfWeek(day), startOfWeek(current)) ? previous : day.getTime()
          case 'agenda': {
            const from = startOfDay(current)
            const to = endOfDay(addDays(from, AGENDA_DAYS - 1))
            const inWindow = day.getTime() >= from.getTime() && day.getTime() <= to.getTime()
            return inWindow ? previous : day.getTime()
          }
          case 'month':
          default:
            return isSameMonth(day, current) ? previous : startOfMonth(day).getTime()
        }
      })
    },
    [view],
  )

  /* --------------------------------------------------------------- zijbalk */

  const handleToggleSidebar = useCallback((): void => {
    setSidebarOpen((previous) => !previous)
  }, [])

  const handleCloseSidebar = useCallback((): void => {
    setSidebarOpen(false)
  }, [])

  const handleSidebarSelectDate = useCallback(
    (date: Date): void => {
      handleSelectDate(date)
      setSidebarOpen(false)
    },
    [handleSelectDate],
  )

  /* --------------------------------------------------------------- dialoog */

  const handleOpenOccurrence = useCallback((occurrence: Occurrence): void => {
    setDialog({
      open: true,
      event: occurrence.event,
      initialTime: occurrence.start.getTime(),
      occurrenceDate: occurrence.date,
    })
  }, [])

  const handleSidebarSelectOccurrence = useCallback(
    (occurrence: Occurrence): void => {
      handleOpenOccurrence(occurrence)
      setSidebarOpen(false)
    },
    [handleOpenOccurrence],
  )

  const openCreateDialog = useCallback((date: Date, withTime: boolean): void => {
    setDialog({
      open: true,
      event: undefined,
      initialTime: suggestedStart(date, withTime).getTime(),
      occurrenceDate: undefined,
    })
  }, [])

  /** Maand- en agendaweergave leveren een dag zonder bruikbare tijd. */
  const handleCreateAtDay = useCallback(
    (date: Date): void => {
      openCreateDialog(date, false)
    },
    [openCreateDialog],
  )

  /** De weekweergave levert een op het kwartier afgerond tijdstip. */
  const handleCreateAtTime = useCallback(
    (date: Date): void => {
      openCreateDialog(date, true)
    },
    [openCreateDialog],
  )

  /** "Nieuw evenement" uit de kopbalk of de sneltoets `n`. */
  const handleCreate = useCallback((): void => {
    openCreateDialog(new Date(selectedTime), false)
  }, [openCreateDialog, selectedTime])

  const handleCloseDialog = useCallback((): void => {
    setDialog((previous) => closedDialog(previous.initialTime))
  }, [])

  const handleSave = useCallback(
    (draft: EventDraft): void => {
      if (draft.id === undefined) {
        addEvent(draft)
      } else {
        updateEvent(draft.id, draft)
      }
      setDialog((previous) => closedDialog(previous.initialTime))
      showToast('Evenement opgeslagen.')
    },
    [addEvent, updateEvent, showToast],
  )

  const handleDelete = useCallback(
    (event: CalendarEvent): void => {
      deleteEvent(event.id)
      setDialog((previous) => closedDialog(previous.initialTime))
      showToast(`"${event.title}" verwijderd — ongedaan maken met ${UNDO_SHORTCUT_LABEL}.`)
    },
    [deleteEvent, showToast],
  )

  const handleDeleteOccurrence = useCallback(
    (event: CalendarEvent, date: LocalDate): void => {
      const known = event.exceptions.includes(date)
      deleteOccurrence(event.id, date)
      setDialog((previous) => closedDialog(previous.initialTime))
      showToast(
        known
          ? 'Deze afspraak stond al niet meer in de reeks.'
          : `Eén afspraak uit "${event.title}" verwijderd — ongedaan maken met ${UNDO_SHORTCUT_LABEL}.`,
      )
    },
    [deleteOccurrence, showToast],
  )

  /* ------------------------------------------------------- ongedaan maken - */

  const handleUndo = useCallback((): void => {
    if (!canUndo) {
      showToast('Er is niets om ongedaan te maken.')
      return
    }
    undo()
    showToast('Laatste wijziging ongedaan gemaakt.')
  }, [canUndo, undo, showToast])

  /* --------------------------------------------------------- import/export */

  const importIcs = useCallback(
    async (file: File): Promise<void> => {
      try {
        const text = await file.text()
        const result = icsToEvents(text, categories)
        replaceAll({
          events: events.concat(result.events),
          categories: result.categories,
        })

        const imported = result.events.length
        const head =
          imported === 0
            ? `Geen evenementen gevonden in "${file.name}"`
            : `${countLabel(imported)} geïmporteerd uit "${file.name}"`
        const warnings = result.warnings.length
        const tail =
          warnings === 0
            ? '.'
            : ` — ${warnings === 1 ? '1 waarschuwing' : `${warnings} waarschuwingen`}: ${
                result.warnings[0] ?? ''
              }`
        showToast(`${head}${tail}`)
      } catch {
        showToast(`Het bestand "${file.name}" kon niet worden gelezen.`)
      }
    },
    [events, categories, replaceAll, showToast],
  )

  const handleImport = useCallback(
    (file: File): void => {
      void importIcs(file)
    },
    [importIcs],
  )

  const handleExport = useCallback((): void => {
    const contents = eventsToIcs(events, categories)
    downloadIcs(EXPORT_FILENAME, contents)
    showToast(`${countLabel(events.length)} geëxporteerd naar ${EXPORT_FILENAME}.`)
  }, [events, categories, showToast])

  /* ------------------------------------------------------------ sneltoetsen */

  const focusSearch = useCallback((): void => {
    const input = document.querySelector<HTMLInputElement>(SEARCH_INPUT_SELECTOR)
    if (input === null) return
    input.focus()
    input.select()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) return
      // In een formulierveld is een losse letter gewoon tekst, en boven een
      // open venster horen de globale sneltoetsen te zwijgen.
      if (modalOpen || isEditableTarget(event.target)) return

      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        handleUndo()
        return
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return

      switch (event.key) {
        case 'm':
        case 'M':
          event.preventDefault()
          setView('month')
          break
        case 'w':
        case 'W':
          event.preventDefault()
          setView('week')
          break
        case 'a':
        case 'A':
          event.preventDefault()
          setView('agenda')
          break
        case 't':
        case 'T':
          event.preventDefault()
          handleToday()
          break
        case 'n':
        case 'N':
          event.preventDefault()
          handleCreate()
          break
        case '/':
          event.preventDefault()
          focusSearch()
          break
        case '?':
          event.preventDefault()
          setShortcutsOpen(true)
          break
        default:
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [modalOpen, handleToday, handleCreate, handleUndo, focusSearch])

  const handleCloseShortcuts = useCallback((): void => {
    setShortcutsOpen(false)
  }, [])

  /* ------------------------------------------------------------- weergaven */

  const viewProps = {
    anchor,
    occurrences,
    categories,
    selectedDate,
    onSelectDate: handleSelectDate,
    onOpenOccurrence: handleOpenOccurrence,
  }

  return (
    <div className="app">
      <a className="app__skip" href="#hoofdinhoud">
        Naar de kalender
      </a>

      <div className="app__header">
        <button
          type="button"
          className="btn btn-ghost btn-icon app__menu"
          aria-label={sidebarOpen ? 'Zijbalk sluiten' : 'Zijbalk openen'}
          title={sidebarOpen ? 'Zijbalk sluiten' : 'Zijbalk openen'}
          aria-expanded={sidebarOpen}
          aria-controls="app-zijbalk"
          onClick={handleToggleSidebar}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>

        <CalendarHeader
          view={view}
          onViewChange={setView}
          anchor={anchor}
          onNavigate={handleNavigate}
          onToday={handleToday}
          query={query}
          onQueryChange={setQuery}
          themeMode={theme.mode}
          onThemeModeChange={theme.setMode}
          onCreate={handleCreate}
          onExport={handleExport}
          onImport={handleImport}
          eventCount={occurrences.length}
        />
      </div>

      <div className="app__sidebar" id="app-zijbalk">
        <Sidebar
          anchor={anchor}
          selectedDate={selectedDate}
          onSelectDate={handleSidebarSelectDate}
          categories={categories}
          activeCategoryIds={activeCategoryIds}
          onToggleCategory={handleToggleCategory}
          onAddCategory={addCategory}
          onUpdateCategory={updateCategory}
          onDeleteCategory={deleteCategory}
          upcoming={upcoming}
          onSelectOccurrence={handleSidebarSelectOccurrence}
          open={sidebarOpen}
          onClose={handleCloseSidebar}
        />
      </div>

      <main className="app__main" id="hoofdinhoud" tabIndex={-1}>
        <div
          className="app__view"
          id={VIEW_PANEL_ID}
          role="tabpanel"
          aria-labelledby={viewTabId(view)}
        >
          {view === 'month' && <MonthView {...viewProps} onCreateAt={handleCreateAtDay} />}
          {view === 'week' && <WeekView {...viewProps} onCreateAt={handleCreateAtTime} />}
          {view === 'agenda' && <AgendaView {...viewProps} onCreateAt={handleCreateAtDay} />}
        </div>
      </main>

      <EventDialog
        open={dialog.open}
        event={dialog.event}
        initialDate={dialogInitialDate}
        categories={categories}
        onSave={handleSave}
        onDelete={handleDelete}
        onDeleteOccurrence={handleDeleteOccurrence}
        onClose={handleCloseDialog}
        occurrenceDate={dialog.occurrenceDate}
      />

      <Modal open={shortcutsOpen} title="Sneltoetsen" onClose={handleCloseShortcuts} size="sm">
        <p className="app__shortcuts-intro">
          Deze toetsen werken zolang de focus niet in een invoerveld staat en er geen venster
          openstaat.
        </p>
        <dl className="app__shortcuts">
          {SHORTCUTS.map((shortcut) => (
            <div className="app__shortcut" key={shortcut.keys}>
              <dt>
                <kbd className="app__key">{shortcut.keys}</kbd>
              </dt>
              <dd>{shortcut.description}</dd>
            </div>
          ))}
        </dl>
      </Modal>

      <Toast message={toast} onDismiss={dismissToast} />
    </div>
  )
}
