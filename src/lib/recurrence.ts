/**
 * Uitvouwen en omschrijven van herhalingsreeksen.
 *
 * Volledig puur: geen React, geen DOM, geen globale staat. Alle datumrekenkunde
 * gebeurt op *lokale* kalendervelden (jaar/maand/dag), niet op milliseconden,
 * zodat een afspraak van 09:00 ook rond een zomertijdovergang 09:00 blijft.
 */

import type { CalendarEvent, LocalDate, Recurrence } from '../types'
import { MONTH_LABELS, WEEKDAY_LABELS_SHORT, endOfDay, parseLocal, toLocalDate } from './date'

/** Harde bovengrens op het aantal verschijningen dat één aanroep oplevert. */
const MAX_OCCURRENCES = 1000

/**
 * Veiligheidsteller: het maximale aantal kandidaten dat we onderzoeken. Bij
 * 'monthly'/'yearly' worden niet-bestaande dagen overgeslagen zonder dat er een
 * verschijning ontstaat, dus die teller staat los van `MAX_OCCURRENCES`.
 */
const MAX_STEPS = 20_000

const MS_PER_DAY = 86_400_000

/** Standaardwaarde voor een nieuw event: geen herhaling. */
export const NO_RECURRENCE: Recurrence = {
  freq: 'none',
  interval: 1,
  end: { kind: 'never' },
}

/** True zodra er daadwerkelijk een reeks is (`freq` is niet `'none'`). */
export function isRecurring(recurrence: Recurrence): boolean {
  return recurrence != null && recurrence.freq !== 'none'
}

/**
 * Startdatums van alle verschijningen van `event` die binnen `[from, to]`
 * *beginnen*, oplopend gesorteerd en met de `exceptions` eruit gefilterd.
 *
 * Afspraken:
 * - `end.kind: 'count'` telt vanaf de eerste verschijning (de start is nr. 1) en
 *   telt data uit `exceptions` **mee** als verbruikte plek; het filteren gebeurt
 *   dus pas nadat er geteld is.
 * - `end.kind: 'until'` loopt tot en met de hele einddag (23:59:59.999).
 * - `'monthly'`/`'yearly'` **slaan** maanden/jaren zonder de gevraagde dag
 *   **over** (31 februari, 29 februari in een niet-schrikkeljaar); er wordt
 *   bewust niet geklemd zoals `addMonths()` doet.
 * - Verschijningen vóór `from` worden overgeslagen maar tellen wél mee voor
 *   `count`; daarom itereert de reeks vanaf zijn eigen start.
 * - Er komen nooit meer dan 1000 verschijningen uit één aanroep.
 */
export function expandOccurrences(event: CalendarEvent, from: Date, to: Date): Date[] {
  const starts = collectStarts(event, from, to)
  const raw = event.exceptions
  const exceptions = new Set<LocalDate>(Array.isArray(raw) ? raw : [])
  const kept = exceptions.size === 0 ? starts : starts.filter((x) => !exceptions.has(toLocalDate(x)))
  kept.sort((a, b) => a.getTime() - b.getTime())
  return kept
}

/**
 * Leesbare Nederlandse omschrijving van een herhaling, bv.
 * `'Om de 2 weken op ma, wo — tot 31 december 2026'`.
 */
export function describeRecurrence(recurrence: Recurrence): string {
  if (recurrence == null || recurrence.freq === 'none') return 'Eenmalig'

  const interval = normalizeInterval(recurrence.interval)
  let text: string

  switch (recurrence.freq) {
    case 'daily':
      text = interval === 1 ? 'Elke dag' : `Om de ${interval} dagen`
      break
    case 'weekly': {
      text = interval === 1 ? 'Elke week' : `Om de ${interval} weken`
      const labels = weekdayLabels(recurrence.byWeekday)
      if (labels.length > 0) text += ` op ${labels.join(', ')}`
      break
    }
    case 'monthly':
      text = interval === 1 ? 'Elke maand' : `Om de ${interval} maanden`
      break
    case 'yearly':
      text = interval === 1 ? 'Elk jaar' : `Om de ${interval} jaar`
      break
    default:
      return 'Eenmalig'
  }

  const end = recurrence.end
  if (end != null && end.kind === 'until') {
    const until = parseLocal(end.until)
    if (Number.isFinite(until.getTime())) text += ` — tot ${formatLongDate(until)}`
  } else if (end != null && end.kind === 'count') {
    const count = normalizeCount(end.count)
    if (count > 0) text += ` — ${count} keer`
  }

  return text
}

/* ------------------------------------------------------------------ *
 * Generator
 * ------------------------------------------------------------------ */

/** Genereert de startdatums binnen het venster; exceptions zijn nog niet gefilterd. */
function collectStarts(event: CalendarEvent, from: Date, to: Date): Date[] {
  const start = parseLocal(event.start)
  const startTime = start.getTime()
  const fromTime = from.getTime()
  const toTime = to.getTime()

  if (!Number.isFinite(startTime) || !Number.isFinite(fromTime) || !Number.isFinite(toTime)) return []
  if (toTime < fromTime) return []

  const recurrence = event.recurrence ?? NO_RECURRENCE
  const freq = recurrence.freq

  if (freq === 'none') {
    return startTime >= fromTime && startTime <= toTime ? [new Date(startTime)] : []
  }

  const interval = normalizeInterval(recurrence.interval)
  const end = recurrence.end
  const maxCount =
    end != null && end.kind === 'count' ? normalizeCount(end.count) : Number.POSITIVE_INFINITY
  if (maxCount <= 0) return []
  const untilTime =
    end != null && end.kind === 'until' ? untilBound(end.until) : Number.POSITIVE_INFINITY

  const collected: Date[] = []
  /** Aantal verschijningen dat de reeks heeft opgeleverd; dit telt voor `count`. */
  let produced = 0
  let steps = 0
  let stopped = false

  /** Biedt één kandidaat aan; regelt `until`, `count`, het venster en de bovengrens. */
  const emit = (candidate: Date): void => {
    const t = candidate.getTime()
    // Kandidaten vóór de start horen niet bij de reeks (bv. de maandag in de
    // eerste week van een wekelijkse reeks die op woensdag begint).
    if (t < startTime) return
    if (t > untilTime || produced >= maxCount) {
      stopped = true
      return
    }
    produced += 1
    if (t > toTime) {
      stopped = true
      return
    }
    if (t >= fromTime) {
      collected.push(candidate)
      if (collected.length >= MAX_OCCURRENCES) {
        stopped = true
        return
      }
    }
    if (produced >= maxCount) stopped = true
  }

  if (freq === 'daily') {
    let k = 0
    // Slim vooruitspoelen: elke stap levert precies één verschijning op, dus de
    // teller voor `count` is exact bij te werken. Eén periode marge voor de
    // zekerheid; `emit` filtert de rest alsnog.
    const gapDays = calendarDaysBetween(from, start)
    if (gapDays > 0) {
      const skip = Math.max(0, Math.floor(gapDays / interval) - 1)
      k = skip
      produced = skip
    }
    while (!stopped && steps < MAX_STEPS) {
      steps += 1
      emit(shiftDays(start, k * interval))
      k += 1
    }
    return collected
  }

  if (freq === 'weekly') {
    const offsets = weekdayOffsets(recurrence.byWeekday, start)
    // Begin van de week (maandag) waarin de start valt, met de tijd van de start.
    const week0 = shiftDays(start, -mondayOffset(start))
    let period = 0

    const gapWeeks = Math.floor(calendarDaysBetween(from, week0) / 7)
    if (gapWeeks > 0) {
      const skip = Math.max(0, Math.floor(gapWeeks / interval) - 1)
      if (skip >= 1) {
        // Periode 0 levert alleen de weekdagen op die niet vóór de start liggen;
        // elke volgende periode levert er altijd `offsets.length` op.
        let firstPeriod = 0
        for (const offset of offsets) {
          if (shiftDays(week0, offset).getTime() >= startTime) firstPeriod += 1
        }
        produced = firstPeriod + (skip - 1) * offsets.length
        period = skip
      }
    }

    while (!stopped && steps < MAX_STEPS) {
      const base = period * interval * 7
      for (const offset of offsets) {
        if (stopped || steps >= MAX_STEPS) break
        steps += 1
        emit(shiftDays(week0, base + offset))
      }
      period += 1
    }
    return collected
  }

  if (freq === 'monthly') {
    const day = start.getDate()
    const baseMonth = start.getFullYear() * 12 + start.getMonth()
    let k = 0
    while (!stopped && steps < MAX_STEPS) {
      steps += 1
      const total = baseMonth + k * interval
      const year = Math.floor(total / 12)
      const month = total - year * 12
      if (monthAnchor(year, month).getTime() > toTime) break
      const candidate = makeLocalDate(year, month, day, start)
      // Bestaat de dag niet in deze maand (31 februari)? Dan slaan we hem over.
      if (candidate.getMonth() === month && candidate.getDate() === day) emit(candidate)
      k += 1
    }
    return collected
  }

  if (freq === 'yearly') {
    const day = start.getDate()
    const month = start.getMonth()
    const baseYear = start.getFullYear()
    let k = 0
    while (!stopped && steps < MAX_STEPS) {
      steps += 1
      const year = baseYear + k * interval
      if (monthAnchor(year, 0).getTime() > toTime) break
      const candidate = makeLocalDate(year, month, day, start)
      // 29 februari bestaat alleen in schrikkeljaren.
      if (candidate.getMonth() === month && candidate.getDate() === day) emit(candidate)
      k += 1
    }
    return collected
  }

  return collected
}

/* ------------------------------------------------------------------ *
 * Interne hulpfuncties
 * ------------------------------------------------------------------ */

/** `interval` mag nooit 0 of negatief zijn; defensief terugvallen op 1. */
function normalizeInterval(interval: number): number {
  if (!Number.isFinite(interval)) return 1
  const n = Math.floor(interval)
  return n >= 1 ? n : 1
}

/** Een onbruikbare `count` levert 0 verschijningen op. */
function normalizeCount(count: number): number {
  if (!Number.isFinite(count)) return 0
  return Math.max(0, Math.floor(count))
}

/** `until` is inclusief: de grens ligt op 23:59:59.999 van de einddag. */
function untilBound(until: LocalDate): number {
  const parsed = parseLocal(until)
  if (!Number.isFinite(parsed.getTime())) return Number.POSITIVE_INFINITY
  return endOfDay(parsed).getTime()
}

/** Aantal hele kalenderdagen tussen `a` en `b` (`a - b`), tijdzone-veilig. */
function calendarDaysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((ua - ub) / MS_PER_DAY)
}

/** Dagafstand van `d` tot de maandag van zijn week (0 = maandag … 6 = zondag). */
function mondayOffset(d: Date): number {
  return (d.getDay() + 6) % 7
}

/** `base` verschoven met `days` kalenderdagen, met behoud van de tijd van de dag. */
function shiftDays(base: Date, days: number): Date {
  return makeLocalDate(base.getFullYear(), base.getMonth(), base.getDate() + days, base)
}

/**
 * Bouwt een lokale datum zonder de tweecijferige-jaar-val van `new Date(y, m, d)`
 * (jaar 0–99 zou daar op 1900 + y uitkomen). De tijd van de dag komt van `time`.
 * Bestaat de dag niet in die maand, dan rolt de datum door naar de volgende
 * maand; de aanroeper controleert dat en slaat zo'n maand over.
 */
function makeLocalDate(year: number, month: number, day: number, time: Date): Date {
  const d = new Date(2000, 0, 1, time.getHours(), time.getMinutes(), time.getSeconds(), time.getMilliseconds())
  d.setFullYear(year, month, day)
  return d
}

/** Middernacht op de eerste van de maand; gebruikt als bovengrens-check. */
function monthAnchor(year: number, month: number): Date {
  const d = new Date(2000, 0, 1, 0, 0, 0, 0)
  d.setFullYear(year, month, 1)
  return d
}

/**
 * Zet `byWeekday` (0 = zondag … 6 = zaterdag) om naar dagoffsets vanaf maandag
 * (0 = maandag … 6 = zondag), ontdubbeld en oplopend. Leeg of ongeldig valt
 * terug op de weekdag van de start.
 */
function weekdayOffsets(byWeekday: number[] | undefined, start: Date): number[] {
  const offsets = toOffsetSet(byWeekday)
  if (offsets.size === 0) offsets.add(mondayOffset(start))
  return [...offsets].sort((a, b) => a - b)
}

function toOffsetSet(byWeekday: number[] | undefined): Set<number> {
  const offsets = new Set<number>()
  if (!Array.isArray(byWeekday)) return offsets
  for (const raw of byWeekday) {
    if (!Number.isFinite(raw)) continue
    const weekday = Math.floor(raw)
    if (weekday < 0 || weekday > 6) continue
    offsets.add((weekday + 6) % 7)
  }
  return offsets
}

/** Korte weekdaglabels ('ma', 'wo'), maandag eerst. */
function weekdayLabels(byWeekday: number[] | undefined): string[] {
  const offsets = [...toOffsetSet(byWeekday)].sort((a, b) => a - b)
  const labels: string[] = []
  for (const offset of offsets) {
    const label = WEEKDAY_LABELS_SHORT[offset]
    if (label != null && label.length > 0) labels.push(label)
  }
  return labels
}

/** '31 december 2026'. */
function formatLongDate(d: Date): string {
  const month = MONTH_LABELS[d.getMonth()]
  const parts = [String(d.getDate()), month ?? '', String(d.getFullYear())]
  return parts.filter((p) => p.length > 0).join(' ')
}
