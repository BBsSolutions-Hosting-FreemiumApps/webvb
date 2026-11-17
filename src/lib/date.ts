/**
 * Pure datumhulpmiddelen voor de evenementenkalender.
 *
 * Alle functies werken in de **lokale** tijdzone en de **Nederlandse** locale
 * (`nl-NL`); de week begint altijd op maandag. Er worden bewust geen
 * `Intl`-formatters of externe bibliotheken gebruikt, zodat de uitvoer
 * deterministisch is, ongeacht de ICU-data van de omgeving.
 *
 * Belangrijk: gebruik nooit `new Date(someString)` op een lokale ISO-string
 * zonder tijdzone — een datum-only string wordt dan als UTC gelezen en kan een
 * dag verspringen. Gebruik `parseLocal()`.
 */

import type { CalendarView, LocalDate, LocalDateTime } from '../types'

/** Weekdagafkortingen, maandag eerst. */
export const WEEKDAY_LABELS_SHORT: readonly string[] = [
  'ma',
  'di',
  'wo',
  'do',
  'vr',
  'za',
  'zo',
]

/** Volledige weekdagnamen, maandag eerst. */
export const WEEKDAY_LABELS_LONG: readonly string[] = [
  'maandag',
  'dinsdag',
  'woensdag',
  'donderdag',
  'vrijdag',
  'zaterdag',
  'zondag',
]

/** Volledige maandnamen, januari eerst. */
export const MONTH_LABELS: readonly string[] = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
]

/** Maandafkortingen zoals `formatDayShort` ze gebruikt. Intern. */
const MONTH_LABELS_SHORT: readonly string[] = [
  'jan',
  'feb',
  'mrt',
  'apr',
  'mei',
  'jun',
  'jul',
  'aug',
  'sep',
  'okt',
  'nov',
  'dec',
]

const MS_PER_DAY = 86_400_000
const MS_PER_MINUTE = 60_000

/** En-dash met spaties eromheen, gebruikt in bereiken. */
const RANGE_DASH = ' – '

/** `YYYY-MM-DD` met optioneel `THH:mm` of `THH:mm:ss`. */
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value)
}

function pad4(value: number): string {
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  return `${sign}${abs.toString().padStart(4, '0')}`
}

/** Veilige labelopzoeking: `noUncheckedIndexedAccess` maakt indexeren `T | undefined`. */
function labelAt(labels: readonly string[], index: number): string {
  return labels[index] ?? ''
}

/** Maandagbasis: maandag = 0 ... zondag = 6. */
function mondayIndex(d: Date): number {
  return (d.getDay() + 6) % 7
}

function monthLabel(d: Date): string {
  return labelAt(MONTH_LABELS, d.getMonth())
}

/** Aantal dagen in de gegeven maand (0-gebaseerd maandnummer). */
function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

/** Bouwt een lokale datum en corrigeert jaren < 100 (die JS naar 19xx schuift). */
function makeLocal(
  year: number,
  monthIndex: number,
  day: number,
  hours = 0,
  minutes = 0,
  seconds = 0,
  ms = 0,
): Date {
  const d = new Date(year, monthIndex, day, hours, minutes, seconds, ms)
  if (year >= 0 && year < 100) d.setFullYear(year)
  return d
}

/**
 * Leest `'YYYY-MM-DD'` of `'YYYY-MM-DDTHH:mm'` (seconden optioneel) als lokale
 * tijd. Ontbrekende tijd wordt middernacht. Bij onleesbare of onmogelijke
 * invoer (bv. `2026-02-30`) komt er een ongeldige `Date` terug; test dat met
 * `Number.isNaN(result.getTime())`.
 */
export function parseLocal(value: LocalDateTime | LocalDate): Date {
  if (typeof value !== 'string') return new Date(NaN)
  const match = LOCAL_PATTERN.exec(value.trim())
  if (!match) return new Date(NaN)

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hours = match[4] === undefined ? 0 : Number(match[4])
  const minutes = match[5] === undefined ? 0 : Number(match[5])
  const seconds = match[6] === undefined ? 0 : Number(match[6])

  if (month < 1 || month > 12) return new Date(NaN)
  if (day < 1 || day > daysInMonth(year, month - 1)) return new Date(NaN)
  if (hours > 23 || minutes > 59 || seconds > 59) return new Date(NaN)

  return makeLocal(year, month - 1, day, hours, minutes, seconds, 0)
}

/** `'YYYY-MM-DDTHH:mm'` in lokale tijd. */
export function toLocalDateTime(d: Date): LocalDateTime {
  return `${toLocalDate(d)}T${toTimeString(d)}`
}

/** `'YYYY-MM-DD'` in lokale tijd. */
export function toLocalDate(d: Date): LocalDate {
  return `${pad4(d.getFullYear())}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** `'HH:mm'` in lokale tijd. */
export function toTimeString(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** Middernacht aan het begin van de dag van `d`. */
export function startOfDay(d: Date): Date {
  return makeLocal(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0)
}

/** Laatste millisecond van de dag van `d` (23:59:59.999). */
export function endOfDay(d: Date): Date {
  return makeLocal(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
}

/** Maandag 00:00 van de week waarin `d` valt. Zondag hoort bij de vorige week. */
export function startOfWeek(d: Date): Date {
  const start = startOfDay(d)
  start.setDate(start.getDate() - mondayIndex(d))
  return start
}

/** Zondag 23:59:59.999 van de week waarin `d` valt. */
export function endOfWeek(d: Date): Date {
  const start = startOfWeek(d)
  start.setDate(start.getDate() + 6)
  return endOfDay(start)
}

/** De eerste van de maand, 00:00. */
export function startOfMonth(d: Date): Date {
  return makeLocal(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0)
}

/** De laatste dag van de maand, 23:59:59.999. */
export function endOfMonth(d: Date): Date {
  return makeLocal(
    d.getFullYear(),
    d.getMonth(),
    daysInMonth(d.getFullYear(), d.getMonth()),
    23,
    59,
    59,
    999,
  )
}

/** `n` dagen erbij (negatief mag). De tijd van de dag blijft behouden. */
export function addDays(d: Date, n: number): Date {
  const next = new Date(d.getTime())
  next.setDate(next.getDate() + n)
  return next
}

/** `n` weken erbij (negatief mag). */
export function addWeeks(d: Date, n: number): Date {
  return addDays(d, n * 7)
}

/**
 * `n` maanden erbij, met klemming van de dag: 31 januari + 1 maand wordt
 * 28 (of 29) februari in plaats van 2 of 3 maart.
 */
export function addMonths(d: Date, n: number): Date {
  const day = d.getDate()
  const targetMonth = d.getMonth() + n
  const targetYear = d.getFullYear() + Math.floor(targetMonth / 12)
  const normalizedMonth = ((targetMonth % 12) + 12) % 12
  const clampedDay = Math.min(day, daysInMonth(targetYear, normalizedMonth))
  return makeLocal(
    targetYear,
    normalizedMonth,
    clampedDay,
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
    d.getMilliseconds(),
  )
}

/** `n` jaren erbij; 29 februari klemt naar 28 februari in een niet-schrikkeljaar. */
export function addYears(d: Date, n: number): Date {
  return addMonths(d, n * 12)
}

/** `n` minuten erbij (negatief mag). */
export function addMinutes(d: Date, n: number): Date {
  return new Date(d.getTime() + n * MS_PER_MINUTE)
}

/** Vallen `a` en `b` op dezelfde kalenderdag? */
export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** Vallen `a` en `b` in dezelfde maand van hetzelfde jaar? */
export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()
}

/** Valt `d` vandaag? */
export function isToday(d: Date): boolean {
  return isSameDay(d, new Date())
}

/** Zaterdag of zondag? */
export function isWeekend(d: Date): boolean {
  const day = d.getDay()
  return day === 0 || day === 6
}

/**
 * `a - b` in hele kalenderdagen. Beide kanten worden eerst naar middernacht
 * genormaliseerd, zodat een zomertijdsprong geen halve dag oplevert.
 */
export function differenceInCalendarDays(a: Date, b: Date): number {
  const aMidnight = startOfDay(a).getTime()
  const bMidnight = startOfDay(b).getTime()
  return Math.round((aMidnight - bMidnight) / MS_PER_DAY)
}

/** Houdt `d` binnen `[min, max]`. Levert altijd een nieuwe `Date` op. */
export function clampDate(d: Date, min: Date, max: Date): Date {
  const time = d.getTime()
  if (time < min.getTime()) return new Date(min.getTime())
  if (time > max.getTime()) return new Date(max.getTime())
  return new Date(time)
}

/**
 * De 42 dagen (6 weken × 7) die het maandraster van `monthAnchor` vullen,
 * beginnend op de maandag van de week waarin de 1e valt. Altijd precies 42,
 * ook als de maand met vier of vijf weken toe zou kunnen.
 */
export function monthGridDays(monthAnchor: Date): Date[] {
  const first = startOfWeek(startOfMonth(monthAnchor))
  const days: Date[] = []
  for (let i = 0; i < 42; i += 1) days.push(addDays(first, i))
  return days
}

/** De 7 dagen van de week waarin `d` valt, maandag eerst, elk om 00:00. */
export function weekDays(d: Date): Date[] {
  const first = startOfWeek(d)
  const days: Date[] = []
  for (let i = 0; i < 7; i += 1) days.push(addDays(first, i))
  return days
}

/**
 * ISO-8601 weeknummer (1–53) volgens de donderdagregel: een week hoort bij het
 * jaar waarin haar donderdag valt.
 */
export function isoWeekNumber(d: Date): number {
  const thursday = startOfDay(d)
  thursday.setDate(thursday.getDate() - mondayIndex(d) + 3)

  const firstThursday = makeLocal(thursday.getFullYear(), 0, 4, 0, 0, 0, 0)
  firstThursday.setDate(firstThursday.getDate() - mondayIndex(firstThursday) + 3)

  return 1 + Math.round(differenceInCalendarDays(thursday, firstThursday) / 7)
}

/** `'september 2026'` */
export function formatMonthYear(d: Date): string {
  return `${monthLabel(d)} ${d.getFullYear()}`
}

/** `'zondag 20 september 2026'` */
export function formatDayLong(d: Date): string {
  return `${labelAt(WEEKDAY_LABELS_LONG, mondayIndex(d))} ${formatDayMonthYear(d)}`
}

/** `'20 sep'` */
export function formatDayShort(d: Date): string {
  return `${d.getDate()} ${labelAt(MONTH_LABELS_SHORT, d.getMonth())}`
}

/** `'20 september 2026'`. Intern, basis voor de koppen. */
function formatDayMonthYear(d: Date): string {
  return `${d.getDate()} ${monthLabel(d)} ${d.getFullYear()}`
}

/**
 * `'Hele dag'` bij een hele-dag-event, anders `'09:00 – 10:30'`. Begint en
 * eindigt het event op dezelfde minuut, dan komt alleen de starttijd terug.
 */
export function formatTimeRange(start: Date, end: Date, allDay: boolean): string {
  if (allDay) return 'Hele dag'
  const startMinute = Math.floor(start.getTime() / MS_PER_MINUTE)
  const endMinute = Math.floor(end.getTime() / MS_PER_MINUTE)
  if (startMinute === endMinute) return toTimeString(start)
  return `${toTimeString(start)}${RANGE_DASH}${toTimeString(end)}`
}

/**
 * Kop boven de kalender:
 * - `month` → `'september 2026'`
 * - `week` → `'Week 39 · 21 – 27 september 2026'` (maand en jaar worden
 *   samengevoegd zolang de week binnen één maand blijft)
 * - `agenda` → `'Agenda vanaf 20 september 2026'`
 */
export function formatRangeHeading(view: CalendarView, anchor: Date): string {
  switch (view) {
    case 'month':
      return formatMonthYear(anchor)
    case 'week': {
      const start = startOfWeek(anchor)
      const end = addDays(start, 6)
      const week = isoWeekNumber(start)
      let range: string
      if (start.getFullYear() !== end.getFullYear()) {
        range = `${formatDayMonthYear(start)}${RANGE_DASH}${formatDayMonthYear(end)}`
      } else if (start.getMonth() !== end.getMonth()) {
        range = `${start.getDate()} ${monthLabel(start)}${RANGE_DASH}${formatDayMonthYear(end)}`
      } else {
        range = `${start.getDate()}${RANGE_DASH}${formatDayMonthYear(end)}`
      }
      return `Week ${week} · ${range}`
    }
    case 'agenda':
      return `Agenda vanaf ${formatDayMonthYear(anchor)}`
    default: {
      const exhaustive: never = view
      return String(exhaustive)
    }
  }
}

/**
 * Overlappen `[aStart, aEnd]` en `[bStart, bEnd]` elkaar? Randen die elkaar
 * precies raken (het eind van de één is het begin van de ander) tellen niet.
 */
export function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime()
}
