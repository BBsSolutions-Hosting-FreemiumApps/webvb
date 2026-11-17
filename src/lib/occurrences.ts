/**
 * Verschijningen van events binnen een tijdvenster.
 *
 * Een `Occurrence` is één concrete uitvoering van een `CalendarEvent`: een
 * niet-herhalend event levert er precies één op, een reeks meerdere. Deze
 * module vouwt reeksen uit binnen een venster, filtert op zoektekst en
 * categorie, groepeert verschijningen per kalenderdag en berekent de
 * kolomlayout voor overlappende afspraken in de weekweergave.
 *
 * Volledig puur: geen React, geen DOM, geen globale staat. Alle datumrekenkunde
 * loopt via `./date`, het uitvouwen van reeksen via `./recurrence`.
 */

import type { CalendarEvent, CategoryId, LocalDate, Occurrence } from '../types'
import {
  addDays,
  differenceInCalendarDays,
  parseLocal,
  rangesOverlap,
  startOfDay,
  toLocalDate,
} from './date'
import { expandOccurrences, isRecurring } from './recurrence'

/** Filter op zoektekst en/of categorie. Lege velden filteren niets weg. */
export interface OccurrenceFilter {
  /** Hoofdletterongevoelige zoektekst; zoekt in titel, omschrijving en locatie. */
  query?: string
  /** Alleen events met een van deze categorieën. Leeg of ontbrekend = alles. */
  categoryIds?: CategoryId[]
}

/** Eén verschijning met haar plek in het kolomraster van een dag. */
export interface DayColumnLayout {
  occurrence: Occurrence
  /** 0-gebaseerde kolomindex binnen het cluster overlappende afspraken. */
  column: number
  /** Breedte (aantal kolommen) van het cluster waar deze verschijning in zit. */
  columns: number
}

/**
 * Bovengrens op het aantal kalenderdagen dat één verschijning in `groupByDate`
 * kan beslaan. Beschermt tegen kapotte data (een event dat per ongeluk jaren
 * duurt) zonder dat een normaal meerdaags event er last van heeft.
 */
const MAX_SPAN_DAYS = 366

const MS_PER_DAY = 86_400_000

/**
 * Duur van een event in lokale kalendervelden: hoeveel kalenderdagen het
 * overspant en op welke kloktijd het eindigt. Zie `eventDuration()`.
 */
interface LocalDuration {
  /** Aantal hele kalenderdagen tussen de startdag en de einddag. */
  days: number
  hours: number
  minutes: number
  seconds: number
  ms: number
  /** Ruwe duur in milliseconden; alleen gebruikt als zoekmarge. */
  approximateMs: number
}

/** Gedeelde duur-nul, ook gebruikt als herkenbare sentinel voor kapotte data. */
const ZERO_DURATION: LocalDuration = {
  days: 0,
  hours: 0,
  minutes: 0,
  seconds: 0,
  ms: 0,
  approximateMs: 0,
}

/** Genormaliseerde vorm van `OccurrenceFilter`, klaar voor snelle vergelijking. */
interface NormalizedFilter {
  /** Al in kleine letters; leeg betekent: niet filteren. */
  query: string
  /** `null` betekent: niet filteren. */
  categoryIds: Set<CategoryId> | null
}

/**
 * Alle verschijningen die het venster `[from, to]` raken, oplopend op starttijd
 * gesorteerd; bij een gelijke starttijd komen hele-dag-events eerst en daarna
 * alfabetisch op titel, zodat de volgorde stabiel is.
 *
 * Een event dat vóór `from` begint maar het venster in doorloopt telt mee: het
 * zoekvenster voor `expandOccurrences` wordt daarom met de duur van het event
 * naar achteren uitgebreid.
 *
 * Randen die elkaar precies raken tellen niet mee (conform `rangesOverlap`):
 * een afspraak die om 00:00 eindigt hoort nog bij de vorige dag. Alleen een
 * momentaan event (duur nul) telt mee zodra het exact op een vensterrand valt.
 */
export function occurrencesInRange(
  events: CalendarEvent[],
  from: Date,
  to: Date,
  filter?: OccurrenceFilter,
): Occurrence[] {
  const fromTime = from.getTime()
  const toTime = to.getTime()
  if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || toTime < fromTime) return []
  if (!Array.isArray(events) || events.length === 0) return []

  const normalized = normalizeFilter(filter)
  const result: Occurrence[] = []

  for (const event of events) {
    if (event == null) continue
    if (!matchesFilter(event, normalized)) continue

    const duration = eventDuration(event)
    // Een event dat vóór het venster begint en erin doorloopt moet ook worden
    // gevonden; daarom zoeken we `duration` verder terug dan `from`. De extra
    // dag marge vangt de 25-uursdag van de herfstovergang af, waarin een
    // verschijning langer duurt dan de opgeslagen duur in milliseconden.
    const searchFrom = new Date(fromTime - duration.approximateMs - MS_PER_DAY)

    for (const start of expandOccurrences(event, searchFrom, to)) {
      const end = occurrenceEnd(start, duration)
      if (!touchesWindow(start, end, from, to)) continue
      result.push(buildOccurrence(event, start, end))
    }
  }

  result.sort(compareOccurrences)
  return result
}

/**
 * Groepeert verschijningen per `LocalDate`. Een meerdaagse verschijning staat op
 * élke kalenderdag die ze raakt, telkens met dezelfde `key`. De sleutels van de
 * Map staan in chronologische volgorde; binnen een dag geldt dezelfde sortering
 * als in `occurrencesInRange`.
 */
export function groupByDate(occurrences: Occurrence[]): Map<LocalDate, Occurrence[]> {
  const grouped = new Map<LocalDate, Occurrence[]>()
  if (!Array.isArray(occurrences) || occurrences.length === 0) return grouped

  for (const occurrence of [...occurrences].sort(compareOccurrences)) {
    for (const date of spannedDates(occurrence)) {
      const bucket = grouped.get(date)
      if (bucket === undefined) grouped.set(date, [occurrence])
      else bucket.push(occurrence)
    }
  }

  // `YYYY-MM-DD` sorteert lexicografisch gelijk aan chronologisch.
  const ordered = new Map<LocalDate, Occurrence[]>()
  for (const date of [...grouped.keys()].sort()) {
    const bucket = grouped.get(date)
    if (bucket !== undefined) ordered.set(date, bucket)
  }
  return ordered
}

/**
 * Klassieke kolomlayout voor overlappende afspraken binnen één dag.
 *
 * Verschijningen worden op starttijd gesorteerd en samengevoegd tot clusters van
 * (transitief) overlappende afspraken. Binnen een cluster krijgt elke
 * verschijning de laagste kolomindex die nog vrij is; `columns` is de breedte
 * van het cluster waar ze in zit. Zo krijgt een los blok ná een cluster weer
 * kolom 0 van 1.
 *
 * Hele-dag-events horen in de strook bovenaan de weekweergave en niet in het
 * tijdraster; ze worden hier overgeslagen bij het clusteren (ze zouden anders de
 * hele dag vullen) maar staan wél in het resultaat, met kolom 0 van 1.
 */
export function layoutDayColumns(occurrences: Occurrence[]): DayColumnLayout[] {
  if (!Array.isArray(occurrences) || occurrences.length === 0) return []

  const slots: DayColumnLayout[] = [...occurrences]
    .sort(compareOccurrences)
    .map((occurrence) => ({ occurrence, column: 0, columns: 1 }))

  const timed = slots.filter((slot) => !slot.occurrence.allDay)
  for (const cluster of buildClusters(timed)) assignColumns(cluster)

  return slots
}

/* ------------------------------------------------------------------ *
 * Interne hulpfuncties
 * ------------------------------------------------------------------ */

/** Bouwt één verschijning; `key` en `date` volgen uit de starttijd. */
function buildOccurrence(event: CalendarEvent, start: Date, end: Date): Occurrence {
  const date = toLocalDate(start)
  return {
    key: `${event.id}::${date}`,
    event,
    start,
    end,
    allDay: event.allDay === true,
    isRecurring: isRecurring(event.recurrence),
    date,
  }
}

/**
 * Duur van een event, uitgedrukt in **lokale kalendervelden** in plaats van in
 * milliseconden: het aantal hele kalenderdagen tussen de start- en de einddag,
 * plus de kloktijd waarop het event eindigt.
 *
 * Millisecondenrekenkunde zou hier stukgaan op een zomertijdovergang: een
 * hele-dag-event duurt opgeslagen precies 23u59m, maar op de 23-uursdag van de
 * sprong vooruit zou `start + 23u59m` ná middernacht uitkomen en het event een
 * extra kalenderdag laten beslaan; op de 25-uursdag zou het juist een uur te
 * vroeg eindigen. Door het eind met kalendervelden te bouwen loopt 00:00–23:59
 * op élke dag van 00:00 tot 23:59.
 */
function eventDuration(event: CalendarEvent): LocalDuration {
  const start = parseLocal(event.start)
  const end = parseLocal(event.end)
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end.getTime() <= start.getTime()
  ) {
    return ZERO_DURATION
  }

  return {
    days: Math.max(0, differenceInCalendarDays(end, start)),
    hours: end.getHours(),
    minutes: end.getMinutes(),
    seconds: end.getSeconds(),
    ms: end.getMilliseconds(),
    approximateMs: end.getTime() - start.getTime(),
  }
}

/**
 * Het eindmoment van één verschijning, gebouwd uit lokale kalendervelden: de
 * startdag plus `days` kalenderdagen, op de kloktijd waarop het event eindigt.
 * Een duur van nul levert exact de starttijd op.
 */
function occurrenceEnd(start: Date, duration: LocalDuration): Date {
  if (duration === ZERO_DURATION) return new Date(start.getTime())
  const end = addDays(startOfDay(start), duration.days)
  end.setHours(duration.hours, duration.minutes, duration.seconds, duration.ms)
  return end
}

/**
 * Raakt `[start, end]` het venster `[from, to]`? Aanrakende randen tellen niet
 * mee, behalve bij een momentaan event: dat heeft geen duur en telt daarom mee
 * zodra het binnen (of precies op) het venster valt.
 */
function touchesWindow(start: Date, end: Date, from: Date, to: Date): boolean {
  if (end.getTime() <= start.getTime()) {
    const moment = start.getTime()
    return moment >= from.getTime() && moment <= to.getTime()
  }
  return rangesOverlap(start, end, from, to)
}

/** Lege waarden betekenen: niet filteren. */
function normalizeFilter(filter: OccurrenceFilter | undefined): NormalizedFilter {
  const rawQuery = filter?.query
  const query = typeof rawQuery === 'string' ? rawQuery.trim().toLowerCase() : ''

  const rawIds = filter?.categoryIds
  const ids = Array.isArray(rawIds)
    ? rawIds.filter((id): id is CategoryId => typeof id === 'string' && id.length > 0)
    : []

  return { query, categoryIds: ids.length > 0 ? new Set(ids) : null }
}

/** Voldoet het event aan zoektekst én categoriefilter? */
function matchesFilter(event: CalendarEvent, filter: NormalizedFilter): boolean {
  if (filter.categoryIds !== null && !filter.categoryIds.has(event.categoryId)) return false
  if (filter.query.length === 0) return true
  return searchText(event).includes(filter.query)
}

/** Titel, omschrijving en locatie in kleine letters, voor de zoektekst. */
function searchText(event: CalendarEvent): string {
  return [text(event.title), text(event.description), text(event.location)]
    .join('\n')
    .toLowerCase()
}

/** Beschermt tegen ontbrekende velden in data uit localStorage of een import. */
function text(value: string | undefined): string {
  return typeof value === 'string' ? value : ''
}

/**
 * Sorteert op starttijd; bij een gelijke start komen hele-dag-events eerst,
 * daarna alfabetisch op titel en tot slot op `key`, zodat de volgorde volledig
 * bepaald en dus stabiel is.
 */
function compareOccurrences(a: Occurrence, b: Occurrence): number {
  const byStart = a.start.getTime() - b.start.getTime()
  if (byStart !== 0) return byStart

  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1

  const byTitle = text(a.event.title).localeCompare(text(b.event.title), 'nl')
  if (byTitle !== 0) return byTitle

  if (a.key < b.key) return -1
  if (a.key > b.key) return 1
  return 0
}

/**
 * Alle kalenderdagen die deze verschijning raakt. Er wordt gerekend met het
 * laatste moment vóór het eind, zodat een afspraak die om 00:00 eindigt niet op
 * de volgende dag opduikt.
 */
function spannedDates(occurrence: Occurrence): LocalDate[] {
  const firstDay = startOfDay(occurrence.start)
  const startTime = occurrence.start.getTime()
  const endTime = occurrence.end.getTime()
  const lastMoment =
    Number.isFinite(endTime) && endTime > startTime ? new Date(endTime - 1) : occurrence.start

  const rawSpan = differenceInCalendarDays(lastMoment, firstDay)
  const span = Math.min(Math.max(Number.isFinite(rawSpan) ? rawSpan : 0, 0), MAX_SPAN_DAYS)

  const dates: LocalDate[] = []
  for (let i = 0; i <= span; i += 1) dates.push(toLocalDate(addDays(firstDay, i)))
  return dates
}

/**
 * Groepeert op starttijd gesorteerde verschijningen tot clusters die elkaar
 * (transitief) overlappen. Omdat de invoer op start is gesorteerd, hoeft een
 * nieuwe verschijning alleen tegen het bereik van het lopende cluster te worden
 * gehouden: het strekt zich uit tot het verste eind dat we tot nu toe zagen.
 */
function buildClusters(slots: DayColumnLayout[]): DayColumnLayout[][] {
  const clusters: DayColumnLayout[][] = []
  let current: DayColumnLayout[] | null = null
  let clusterStart: Date | null = null
  let clusterEnd: Date | null = null

  for (const slot of slots) {
    const { start, end } = slot.occurrence
    if (
      current === null ||
      clusterStart === null ||
      clusterEnd === null ||
      !rangesOverlap(start, end, clusterStart, clusterEnd)
    ) {
      current = [slot]
      clusters.push(current)
      clusterStart = start
      clusterEnd = end
      continue
    }

    current.push(slot)
    if (end.getTime() > clusterEnd.getTime()) clusterEnd = end
  }

  return clusters
}

/**
 * Wijst binnen één cluster de laagste vrije kolom toe. Een kolom is vrij zodra
 * de nieuwe verschijning het bereik van die kolom niet overlapt; omdat de
 * invoer op start is gesorteerd, groeit dat bereik alleen aan de achterkant.
 */
function assignColumns(cluster: DayColumnLayout[]): void {
  const columnStarts: Date[] = []
  const columnEnds: Date[] = []

  for (const slot of cluster) {
    const { start, end } = slot.occurrence

    let column = 0
    while (column < columnEnds.length) {
      const columnStart = columnStarts[column]
      const columnEnd = columnEnds[column]
      if (columnStart === undefined || columnEnd === undefined) break
      if (!rangesOverlap(start, end, columnStart, columnEnd)) break
      column += 1
    }

    if (column === columnEnds.length) {
      columnStarts.push(start)
      columnEnds.push(end)
    } else {
      const columnEnd = columnEnds[column]
      if (columnEnd === undefined || end.getTime() > columnEnd.getTime()) columnEnds[column] = end
    }

    slot.column = column
  }

  const columns = Math.max(columnEnds.length, 1)
  for (const slot of cluster) slot.columns = columns
}
