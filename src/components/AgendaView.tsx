/**
 * AgendaView — chronologische lijst van de komende 60 dagen vanaf `anchor`.
 *
 * Structuur: één `<ol>` met per dag een `<li>` die een sticky dagkop en een
 * geneste lijst met de verschijningen van die dag bevat. Dagen zonder
 * evenementen komen er niet in voor: `groupByDate` levert alleen dagen op die
 * daadwerkelijk iets bevatten, en het venster filtert de rest weg.
 *
 * Toegankelijkheid:
 * - De buitenste lijst draagt `aria-label="Agendaweergave"`; de dagkoppen zijn
 *   echte koppen (`<h3>`), zodat je er met de koppen-navigatie langs kunt.
 * - Elke rij is een `EventChip` en dus een gewone knop: volledig
 *   toetsenbordbereikbaar, met een volledige toegankelijke naam (titel, dag,
 *   tijd, categorie en of het een reeks is).
 * - "Vandaag" en de geselecteerde dag worden met tekst én `aria-current="date"`
 *   gemarkeerd; kleur is nooit de enige drager.
 * - De herhalingsregel onder een rij staat buiten de knop, zodat de knopnaam
 *   kort blijft terwijl de omschrijving wel zichtbaar en voorleesbaar is.
 *
 * Het component is volledig gestuurd door zijn props en houdt geen eigen
 * datumstaat bij.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import type { Category, CategoryId, LocalDate, Occurrence } from '../types'
import {
  MONTH_LABELS,
  addDays,
  formatDayLong,
  isSameDay,
  isToday,
  parseLocal,
  startOfDay,
  toLocalDate,
} from '../lib/date'
import { groupByDate } from '../lib/occurrences'
import { describeRecurrence } from '../lib/recurrence'
import { EventChip } from './EventChip'
import './AgendaView.css'

export interface AgendaViewProps {
  anchor: Date
  occurrences: Occurrence[]
  categories: Category[]
  selectedDate: Date
  onSelectDate(date: Date): void
  onOpenOccurrence(occurrence: Occurrence): void
  onCreateAt(date: Date): void
}

/** Lengte van het agendavenster in kalenderdagen, `anchor` meegeteld. */
const AGENDA_DAYS = 60

/** Eén dag met minstens één verschijning. */
interface AgendaDay {
  /** `YYYY-MM-DD`, tevens de React-key van de dagrij. */
  date: LocalDate
  /** Middernacht van die dag. */
  day: Date
  /** Alle verschijningen die deze dag raken, al gesorteerd door `groupByDate`. */
  items: Occurrence[]
}

/** Het zichtbare deel van de agenda: de dagen plus het aantal unieke verschijningen. */
interface AgendaContent {
  days: AgendaDay[]
  /** Aantal unieke verschijningen; een meerdaags event telt één keer. */
  total: number
}

/* ------------------------------------------------------------------ *
 * Labels
 * ------------------------------------------------------------------ */

/** `'geen evenementen'` | `'1 evenement'` | `'3 evenementen'`. */
function eventCountLabel(count: number): string {
  if (count <= 0) return 'geen evenementen'
  if (count === 1) return '1 evenement'
  return `${count} evenementen`
}

/** Zelfde telling, met hoofdletter voor het begin van een zin. */
function eventCountSentenceStart(count: number): string {
  if (count <= 0) return 'Geen evenementen'
  return eventCountLabel(count)
}

/** `'20 september'` — zonder jaar. */
function formatDayAndMonth(date: Date): string {
  return `${date.getDate()} ${MONTH_LABELS[date.getMonth()] ?? ''}`.trim()
}

/** `'20 september tot en met 18 november 2026'`, met jaar bij een jaargrens. */
function formatPeriod(from: Date, to: Date): string {
  if (from.getFullYear() !== to.getFullYear()) {
    return `${formatDayAndMonth(from)} ${from.getFullYear()} tot en met ${formatDayAndMonth(to)} ${to.getFullYear()}`
  }
  return `${formatDayAndMonth(from)} tot en met ${formatDayAndMonth(to)} ${to.getFullYear()}`
}

/**
 * Discrete regel boven de lijst, bv. `'24 evenementen in de komende 60 dagen'`.
 * Begint het venster niet vandaag, dan worden de datums genoemd.
 */
function summaryLabel(total: number, from: Date, to: Date): string {
  const period = isToday(from)
    ? `in de komende ${AGENDA_DAYS} dagen`
    : `van ${formatPeriod(from, to)}`
  return `${eventCountSentenceStart(total)} ${period}`
}

/** `'Vandaag'`, `'Morgen'`, `'Gisteren'` of `null`. */
function relativeDayLabel(day: Date, today: Date): string | null {
  if (isToday(day)) return 'Vandaag'
  if (isSameDay(day, addDays(today, 1))) return 'Morgen'
  if (isSameDay(day, addDays(today, -1))) return 'Gisteren'
  return null
}

/** Omschrijving van de reeks, of `null` als het event niet herhaalt. */
function recurrenceLabel(occurrence: Occurrence): string | null {
  if (!occurrence.isRecurring) return null
  const text = describeRecurrence(occurrence.event.recurrence)
  return text === '' || text === 'Eenmalig' ? null : text
}

/* ------------------------------------------------------------------ *
 * Iconen
 * ------------------------------------------------------------------ */

function RepeatIcon(): JSX.Element {
  return (
    <svg
      className="agenda-view__repeat-icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6.6A4.6 4.6 0 0 1 11.6 4.7L13 6" />
      <path d="M13 3.1V6h-2.9" />
      <path d="M13 9.4a4.6 4.6 0 0 1-8.6 1.9L3 10" />
      <path d="M3 12.9V10h2.9" />
    </svg>
  )
}

function PlusIcon(): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    >
      <path d="M8 3.25v9.5M3.25 8h9.5" />
    </svg>
  )
}

/** Kalenderillustratie voor de lege staat; puur decoratief. */
function EmptyIllustration(): JSX.Element {
  return (
    <svg
      className="agenda-view__illustration"
      viewBox="0 0 96 96"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="11" y="21" width="74" height="64" rx="10" />
      <path d="M11 39h74" />
      <path d="M31 13v14M65 13v14" />
      <circle cx="33" cy="55" r="3.5" fill="currentColor" stroke="none" />
      <circle cx="48" cy="55" r="3.5" fill="currentColor" stroke="none" opacity="0.55" />
      <circle cx="63" cy="55" r="3.5" fill="currentColor" stroke="none" opacity="0.3" />
      <path d="M31 71h34" opacity="0.45" />
    </svg>
  )
}

/* ------------------------------------------------------------------ *
 * Component
 * ------------------------------------------------------------------ */

export function AgendaView({
  anchor,
  occurrences,
  categories,
  selectedDate,
  onSelectDate,
  onOpenOccurrence,
  onCreateAt,
}: AgendaViewProps): JSX.Element {
  // Een nieuw `Date`-object met dezelfde tijd mag de memo's niet ongeldig
  // maken; daarom wordt er op de tijdwaarde gememoïseerd.
  const anchorTime = anchor.getTime()

  const windowStart = useMemo(() => startOfDay(new Date(anchorTime)), [anchorTime])
  const windowEnd = useMemo(() => addDays(windowStart, AGENDA_DAYS - 1), [windowStart])

  const firstDate = toLocalDate(windowStart)
  const lastDate = toLocalDate(windowEnd)

  const categoryById = useMemo(() => {
    const map = new Map<CategoryId, Category>()
    for (const category of categories) map.set(category.id, category)
    return map
  }, [categories])

  /**
   * De dagen binnen het venster, chronologisch. `groupByDate` zet een meerdaags
   * event op elke dag die het raakt; het aantal unieke verschijningen telt zo'n
   * event maar één keer, zodat de regel bovenaan klopt.
   */
  const { days, total } = useMemo((): AgendaContent => {
    const grouped = groupByDate(occurrences)
    const result: AgendaDay[] = []
    const seenKeys = new Set<string>()

    // `YYYY-MM-DD` vergelijkt lexicografisch gelijk aan chronologisch.
    for (const [date, items] of grouped) {
      if (date < firstDate || date > lastDate) continue
      const day = parseLocal(date)
      if (Number.isNaN(day.getTime())) continue
      for (const occurrence of items) seenKeys.add(occurrence.key)
      result.push({ date, day, items })
    }

    return { days: result, total: seenKeys.size }
  }, [occurrences, firstDate, lastDate])

  /* --------------------------------------------------------- scrollen -- */

  const scrollRef = useRef<HTMLDivElement | null>(null)

  // Na navigeren naar een andere periode begint de lijst weer bovenaan.
  useEffect(() => {
    const node = scrollRef.current
    if (node !== null) node.scrollTop = 0
  }, [firstDate])

  /* ------------------------------------------------------------ acties -- */

  const handleAddOnDay = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>): void => {
      const iso = event.currentTarget.dataset['date']
      if (iso === undefined) return
      const date = parseLocal(iso)
      if (Number.isNaN(date.getTime())) return
      onSelectDate(date)
      onCreateAt(date)
    },
    [onCreateAt, onSelectDate],
  )

  const handleCreateFromEmpty = useCallback((): void => {
    onCreateAt(selectedDate)
  }, [onCreateAt, selectedDate])

  /* ------------------------------------------------------------ render -- */

  const today = new Date()
  const selectedIso = toLocalDate(selectedDate)
  const summary = summaryLabel(total, windowStart, windowEnd)

  // Er is wél data, maar niets ervan valt in dit venster. Alleen in dat geval
  // ligt het aan de periode en niet aan het filter.
  const hasResultsOutsideWindow = occurrences.length > 0

  return (
    <section className="agenda-view">
      <p className="agenda-view__summary">{summary}</p>

      <div className="agenda-view__scroll" ref={scrollRef}>
        {days.length === 0 ? (
          <div className="agenda-view__empty-wrap">
            <div className="card agenda-view__empty">
              <EmptyIllustration />
              <h3 className="agenda-view__empty-title">Geen evenementen gevonden</h3>
              <p className="agenda-view__empty-text">
                {hasResultsOutsideWindow
                  ? 'Er staan wel evenementen buiten deze periode. Blader naar een andere datum of plan hier iets nieuws.'
                  : 'Er staat niets gepland in deze periode. Pas je zoekopdracht of je categoriefilter aan, of maak meteen een nieuw evenement aan.'}
              </p>
              <button type="button" className="btn btn-primary" onClick={handleCreateFromEmpty}>
                Nieuw evenement
              </button>
            </div>
          </div>
        ) : (
          <ol className="agenda-view__days" aria-label="Agendaweergave">
            {days.map(({ date, day, items }) => {
              const relative = relativeDayLabel(day, today)
              const current = isToday(day)
              const selected = date === selectedIso
              const dayLabel = formatDayLong(day)

              const dayClassName = [
                'agenda-view__day',
                current ? 'agenda-view__day--today' : '',
                selected ? 'agenda-view__day--selected' : '',
              ]
                .filter((part) => part !== '')
                .join(' ')

              return (
                <li className={dayClassName} key={date}>
                  <div
                    className="agenda-view__day-head"
                    // aria-current="date" markeert precies één dag: vandaag.
                    // De gekozen dag krijgt een eigen, voorleesbare aanduiding,
                    // zodat er nooit twee koppen "huidige datum" melden.
                    aria-current={current ? 'date' : undefined}
                  >
                    <h3 className="agenda-view__day-heading">
                      <span className="agenda-view__day-date">{dayLabel}</span>
                      {selected && !current ? <span className="sr-only">, gekozen dag</span> : null}
                      {relative === null ? null : (
                        <span
                          className={
                            current
                              ? 'agenda-view__day-relative agenda-view__day-relative--today'
                              : 'agenda-view__day-relative'
                          }
                        >
                          {relative}
                        </span>
                      )}
                    </h3>
                    <span className="agenda-view__day-count">{eventCountLabel(items.length)}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon agenda-view__day-add"
                      data-date={date}
                      onClick={handleAddOnDay}
                      aria-label={`Nieuw evenement op ${dayLabel}`}
                      title={`Nieuw evenement op ${dayLabel}`}
                    >
                      <PlusIcon />
                    </button>
                  </div>

                  <ol className="agenda-view__events" aria-label={`Evenementen op ${dayLabel}`}>
                    {items.map((occurrence) => {
                      const repeat = recurrenceLabel(occurrence)
                      return (
                        <li className="agenda-view__item" key={`${date}-${occurrence.key}`}>
                          <EventChip
                            occurrence={occurrence}
                            category={categoryById.get(occurrence.event.categoryId)}
                            variant="row"
                            onSelect={onOpenOccurrence}
                          />
                          {repeat === null ? null : (
                            <p className="agenda-view__repeat">
                              <RepeatIcon />
                              {repeat}
                            </p>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </section>
  )
}
