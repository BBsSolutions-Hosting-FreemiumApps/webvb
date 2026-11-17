/**
 * Domeinmodel van de evenementenkalender.
 *
 * Tijdsconventie: alle tijdstippen worden opgeslagen als *lokale* ISO-strings
 * zonder tijdzone in het formaat `YYYY-MM-DDTHH:mm` (zie `LocalDateTime`).
 * Zo blijft een afspraak van 09:00 altijd 09:00, ongeacht de tijdzone waarin
 * het bestand later wordt geopend. Alleen bij .ics-uitwisseling wordt er
 * geconverteerd.
 */

/** Lokale datum zonder tijd, bv. `2026-09-20`. */
export type LocalDate = string

/** Lokale datum + tijd zonder tijdzone, bv. `2026-09-20T09:30`. */
export type LocalDateTime = string

export type EventId = string
export type CategoryId = string

/** Een categorie groepeert evenementen en geeft ze een kleur. */
export interface Category {
  id: CategoryId
  /** Weergavenaam, bv. "Werk". */
  name: string
  /** Basiskleur als hex, bv. `#3b82f6`. Wordt gebruikt voor rand, chip en punt. */
  color: string
}

export type RecurrenceFreq = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'

/** Einde van een herhalingsreeks: nooit, op datum, of na N keer. */
export type RecurrenceEnd =
  | { kind: 'never' }
  | { kind: 'until'; until: LocalDate }
  | { kind: 'count'; count: number }

export interface Recurrence {
  freq: RecurrenceFreq
  /** Stapgrootte, >= 1. `freq: 'weekly'` + `interval: 2` = om de week. */
  interval: number
  /**
   * Alleen bij `freq: 'weekly'`: weekdagen waarop de reeks valt.
   * 0 = zondag ... 6 = zaterdag. Leeg/undefined = de weekdag van de startdatum.
   */
  byWeekday?: number[]
  end: RecurrenceEnd
}

export interface CalendarEvent {
  id: EventId
  title: string
  description: string
  location: string
  /** Bij een hele-dag-event lopen start/end van T00:00 tot T23:59 op de einddag. */
  allDay: boolean
  start: LocalDateTime
  end: LocalDateTime
  categoryId: CategoryId
  recurrence: Recurrence
  /**
   * Startdatums (`LocalDate`) van herhalingen die zijn verwijderd.
   * Hiermee kun je één losse afspraak uit een reeks schrappen.
   */
  exceptions: LocalDate[]
  createdAt: string
  updatedAt: string
}

/**
 * Eén concrete verschijning van een event op de kalender. Een niet-herhalend
 * event levert er precies één op; een reeks levert er meerdere.
 */
export interface Occurrence {
  /** Stabiele sleutel: `${event.id}::${startdatum}`. Uniek per verschijning. */
  key: string
  event: CalendarEvent
  /** Werkelijke start van deze verschijning. */
  start: Date
  /** Werkelijk einde van deze verschijning (exclusief gebruik vermijden: dit is het eindmoment). */
  end: Date
  allDay: boolean
  /** True als dit event een herhalingsreeks heeft (freq !== 'none'). */
  isRecurring: boolean
  /** Datum waarop deze verschijning start, als `LocalDate`. */
  date: LocalDate
}

export type CalendarView = 'month' | 'week' | 'agenda'

export type ThemeMode = 'light' | 'dark' | 'system'

/** Volledige, persisteerbare toestand van de app. */
export interface CalendarState {
  events: CalendarEvent[]
  categories: Category[]
}

/** Velden die het bewerkformulier beheert (id ontbreekt bij een nieuw event). */
export type EventDraft = Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: EventId
}
