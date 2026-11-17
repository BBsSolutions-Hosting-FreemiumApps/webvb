/**
 * Centrale staat van de kalender: evenementen, categorieën en ongedaan maken.
 *
 * De staat leeft in één `useReducer` zodat elke mutatie op precies één plek
 * gebeurt en de rest van de app alleen stabiele callbacks ziet. De reducer zelf
 * is zuiver: hij genereert geen id's, leest de klok niet en raakt
 * `localStorage` niet aan. Alles wat van de buitenwereld afhangt — een vers id,
 * een tijdstempel — wordt in de callback gemaakt en als onderdeel van de actie
 * meegegeven. Wegschrijven gebeurt in een effect dat op de staat let.
 *
 * Ongedaan maken werkt met een stapel voorgaande staten (maximaal
 * `UNDO_LIMIT` diep). Een actie die niets verandert — een onbekend id, een
 * uitzondering die er al staat, de laatste categorie verwijderen — levert
 * dezelfde staat terug en zet dus ook niets op die stapel.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import type {
  CalendarEvent,
  CalendarState,
  Category,
  CategoryId,
  EventDraft,
  EventId,
  LocalDate,
  Recurrence,
  RecurrenceEnd,
} from '../types'
import { createId, loadState, saveState } from '../lib/storage'

/** Zoveel stappen kun je maximaal terug. Ouder dan dat valt van de stapel. */
const UNDO_LIMIT = 25

export interface UseEvents {
  events: CalendarEvent[]
  categories: Category[]
  addEvent(draft: EventDraft): CalendarEvent
  updateEvent(id: EventId, draft: EventDraft): void
  deleteEvent(id: EventId): void
  /** Verwijdert één verschijning uit een reeks door een exception toe te voegen. */
  deleteOccurrence(id: EventId, date: LocalDate): void
  addCategory(name: string, color: string): Category
  updateCategory(id: CategoryId, patch: Partial<Omit<Category, 'id'>>): void
  deleteCategory(id: CategoryId): void
  replaceAll(state: CalendarState): void
  undo(): void
  canUndo: boolean
}

/** De huidige staat plus de stapel waarmee `undo()` terugloopt. */
interface EventsState {
  present: CalendarState
  past: CalendarState[]
}

type Action =
  | { type: 'add-event'; event: CalendarEvent }
  | { type: 'update-event'; id: EventId; draft: EventDraft; timestamp: string }
  | { type: 'delete-event'; id: EventId }
  | { type: 'delete-occurrence'; id: EventId; date: LocalDate; timestamp: string }
  | { type: 'add-category'; category: Category }
  | { type: 'update-category'; id: CategoryId; patch: Partial<Omit<Category, 'id'>> }
  | { type: 'delete-category'; id: CategoryId; timestamp: string }
  | { type: 'replace-all'; state: CalendarState }
  | { type: 'undo' }

/* ------------------------------------------------------------------ *
 * Zuivere helpers
 * ------------------------------------------------------------------ */

function cloneRecurrenceEnd(end: RecurrenceEnd): RecurrenceEnd {
  switch (end.kind) {
    case 'until':
      return { kind: 'until', until: end.until }
    case 'count':
      return { kind: 'count', count: end.count }
    default:
      return { kind: 'never' }
  }
}

/** Diepe kopie, zodat een gedeeld herhalingsobject nooit per ongeluk meemuteert. */
function cloneRecurrence(recurrence: Recurrence): Recurrence {
  const copy: Recurrence = {
    freq: recurrence.freq,
    interval: recurrence.interval,
    end: cloneRecurrenceEnd(recurrence.end),
  }
  if (recurrence.byWeekday !== undefined) {
    copy.byWeekday = [...recurrence.byWeekday]
  }
  return copy
}

/** Ontdubbelde, chronologisch gesorteerde lijst uitzonderingen. */
function normalizeExceptions(exceptions: readonly LocalDate[]): LocalDate[] {
  return [...new Set(exceptions)].sort()
}

/**
 * Bouwt een volledig evenement uit een formulierconcept. Het concept mag een
 * `id` bevatten (bij bewerken), maar identiteit en `createdAt` komen altijd van
 * de aanroeper, nooit uit het formulier.
 */
function eventFromDraft(draft: EventDraft, id: EventId, createdAt: string, updatedAt: string): CalendarEvent {
  return {
    id,
    title: draft.title,
    description: draft.description,
    location: draft.location,
    allDay: draft.allDay,
    start: draft.start,
    end: draft.end,
    categoryId: draft.categoryId,
    recurrence: cloneRecurrence(draft.recurrence),
    exceptions: normalizeExceptions(draft.exceptions),
    createdAt,
    updatedAt,
  }
}

/**
 * Past één actie toe op de kalenderstaat. Verandert er niets, dan komt exact
 * hetzelfde object terug — daar leunt de undo-stapel op.
 */
function applyAction(state: CalendarState, action: Action): CalendarState {
  switch (action.type) {
    case 'add-event':
      return { ...state, events: [...state.events, action.event] }

    case 'update-event': {
      const index = state.events.findIndex((event) => event.id === action.id)
      const existing = state.events[index]
      if (existing === undefined) return state

      const updated = eventFromDraft(action.draft, existing.id, existing.createdAt, action.timestamp)
      const events = [...state.events]
      events[index] = updated
      return { ...state, events }
    }

    case 'delete-event': {
      const events = state.events.filter((event) => event.id !== action.id)
      if (events.length === state.events.length) return state
      return { ...state, events }
    }

    case 'delete-occurrence': {
      const index = state.events.findIndex((event) => event.id === action.id)
      const existing = state.events[index]
      if (existing === undefined) return state
      // Dezelfde datum twee keer schrappen is geen wijziging.
      if (existing.exceptions.includes(action.date)) return state

      const events = [...state.events]
      events[index] = {
        ...existing,
        exceptions: normalizeExceptions([...existing.exceptions, action.date]),
        updatedAt: action.timestamp,
      }
      return { ...state, events }
    }

    case 'add-category':
      return { ...state, categories: [...state.categories, action.category] }

    case 'update-category': {
      const index = state.categories.findIndex((category) => category.id === action.id)
      const existing = state.categories[index]
      if (existing === undefined) return state

      const categories = [...state.categories]
      categories[index] = {
        id: existing.id,
        name: action.patch.name === undefined ? existing.name : action.patch.name,
        color: action.patch.color === undefined ? existing.color : action.patch.color,
      }
      return { ...state, categories }
    }

    case 'delete-category': {
      // Er moet altijd minstens één categorie overblijven; anders zouden
      // evenementen nergens meer naartoe kunnen wijzen.
      if (state.categories.length <= 1) return state

      const categories = state.categories.filter((category) => category.id !== action.id)
      if (categories.length === state.categories.length) return state

      const fallback = categories[0]
      if (fallback === undefined) return state

      const events = state.events.map((event) =>
        event.categoryId === action.id
          ? { ...event, categoryId: fallback.id, updatedAt: action.timestamp }
          : event,
      )
      return { events, categories }
    }

    case 'replace-all': {
      // Een import zonder categorieën zou de invariant breken; dan houden we
      // de bestaande lijst aan.
      const categories =
        action.state.categories.length > 0 ? [...action.state.categories] : [...state.categories]
      const events = [...action.state.events]

      // Levert de import exact dezelfde staat op (bv. een .ics-bestand zonder
      // bruikbare VEVENTs), dan hoort er niets op de undo-stapel te komen:
      // `reducer` herkent een no-op aan het ongewijzigde object.
      if (sameEntries(events, state.events) && sameEntries(categories, state.categories)) {
        return state
      }

      return { events, categories }
    }

    default:
      return state
  }
}

/** Zijn beide lijsten even lang en element voor element referentiegelijk? */
function sameEntries<T>(next: readonly T[], previous: readonly T[]): boolean {
  if (next.length !== previous.length) return false
  return next.every((entry, index) => entry === previous[index])
}

/** Voegt een staat toe aan de historie en knipt de stapel op `UNDO_LIMIT`. */
function pushHistory(past: CalendarState[], entry: CalendarState): CalendarState[] {
  const next = [...past, entry]
  return next.length > UNDO_LIMIT ? next.slice(next.length - UNDO_LIMIT) : next
}

function reducer(state: EventsState, action: Action): EventsState {
  if (action.type === 'undo') {
    const previous = state.past[state.past.length - 1]
    if (previous === undefined) return state
    return { present: previous, past: state.past.slice(0, -1) }
  }

  const present = applyAction(state.present, action)
  if (present === state.present) return state
  return { present, past: pushHistory(state.past, state.present) }
}

/** Lazy initializer: `loadState()` raakt `localStorage` aan en mag maar één keer draaien. */
function createInitialState(): EventsState {
  return { present: loadState(), past: [] }
}

/* ------------------------------------------------------------------ *
 * Hook
 * ------------------------------------------------------------------ */

export function useEvents(): UseEvents {
  const [state, dispatch] = useReducer(reducer, null, createInitialState)
  const { present, past } = state

  // Wegschrijven hoort niet in de reducer thuis (die moet zuiver blijven), dus
  // het gebeurt hier. De ref onthoudt wat er al staat: de staat die bij het
  // opstarten is ingelezen wordt niet meteen teruggeschreven, en een undo naar
  // een eerdere staat wél.
  const lastPersisted = useRef<CalendarState>(present)
  useEffect(() => {
    if (lastPersisted.current === present) return
    lastPersisted.current = present
    saveState(present)
  }, [present])

  const addEvent = useCallback(
    (draft: EventDraft): CalendarEvent => {
      const timestamp = new Date().toISOString()
      const event = eventFromDraft(draft, createId('evt'), timestamp, timestamp)
      dispatch({ type: 'add-event', event })
      return event
    },
    [dispatch],
  )

  const updateEvent = useCallback(
    (id: EventId, draft: EventDraft): void => {
      dispatch({ type: 'update-event', id, draft, timestamp: new Date().toISOString() })
    },
    [dispatch],
  )

  const deleteEvent = useCallback(
    (id: EventId): void => {
      dispatch({ type: 'delete-event', id })
    },
    [dispatch],
  )

  const deleteOccurrence = useCallback(
    (id: EventId, date: LocalDate): void => {
      dispatch({ type: 'delete-occurrence', id, date, timestamp: new Date().toISOString() })
    },
    [dispatch],
  )

  const addCategory = useCallback(
    (name: string, color: string): Category => {
      const category: Category = { id: createId('cat'), name, color }
      dispatch({ type: 'add-category', category })
      return category
    },
    [dispatch],
  )

  const updateCategory = useCallback(
    (id: CategoryId, patch: Partial<Omit<Category, 'id'>>): void => {
      dispatch({ type: 'update-category', id, patch })
    },
    [dispatch],
  )

  const deleteCategory = useCallback(
    (id: CategoryId): void => {
      dispatch({ type: 'delete-category', id, timestamp: new Date().toISOString() })
    },
    [dispatch],
  )

  const replaceAll = useCallback(
    (next: CalendarState): void => {
      dispatch({ type: 'replace-all', state: next })
    },
    [dispatch],
  )

  const undo = useCallback((): void => {
    dispatch({ type: 'undo' })
  }, [dispatch])

  const canUndo = past.length > 0

  return useMemo<UseEvents>(
    () => ({
      events: present.events,
      categories: present.categories,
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
    }),
    [
      present.events,
      present.categories,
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
    ],
  )
}
