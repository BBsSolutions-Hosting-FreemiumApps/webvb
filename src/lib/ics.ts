/**
 * iCalendar-uitwisseling (RFC 5545) voor de evenementenkalender.
 *
 * Export en import zijn puur: geen React, geen globale staat, geen externe
 * afhankelijkheden. Alleen `downloadIcs()` raakt de DOM aan en die functie
 * controleert eerst of er überhaupt een document is (SSR, tests).
 *
 * Tijdconventie — zie `src/types.ts`: intern bewaart de app *lokale* tijd
 * zonder tijdzone. Bij export schrijven we daarom **floating time**
 * (`YYYYMMDDTHHMMSS`, zonder `Z` en zonder `TZID`), zodat 09:00 overal 09:00
 * blijft. Bij import wordt een `Z`-waarde (UTC) wél naar lokale tijd omgerekend.
 *
 * Hele-dag-events: in iCalendar is `DTEND` **exclusief**. Een evenement van één
 * dag op 20 september krijgt dus `DTSTART;VALUE=DATE:20260920` en
 * `DTEND;VALUE=DATE:20260921`. Intern loopt datzelfde event van `T00:00` tot
 * `T23:59` op de laatste dag; bij import wordt er dus een dag afgetrokken.
 */

import type {
  CalendarEvent,
  Category,
  LocalDate,
  LocalDateTime,
  Recurrence,
  RecurrenceEnd,
  RecurrenceFreq,
} from '../types'
import { addDays, parseLocal, toLocalDate, toLocalDateTime } from './date'

/** iCalendar schrijft overal CRLF voor, ook op de laatste regel. */
const CRLF = '\r\n'

/** Maximale regellengte in octetten, exclusief het regeleinde (RFC 5545 §3.1). */
const MAX_LINE_OCTETS = 75

const PRODID = '-//Evenementenkalender//Kalender 1.0//NL'
const CALENDAR_NAME = 'Evenementenkalender'
const UID_DOMAIN = 'evenementenkalender'

/** Titel voor een geïmporteerd VEVENT zonder SUMMARY. */
const FALLBACK_TITLE = '(naamloos)'

/** Categorienaam die wordt aangemaakt als een import nergens bij past. */
const FALLBACK_CATEGORY_NAME = 'Geïmporteerd'

/** Vaste kleurrotatie voor categorieën die tijdens een import ontstaan. */
const IMPORT_PALETTE: readonly string[] = [
  '#3b82f6',
  '#22c55e',
  '#f97316',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#eab308',
  '#ef4444',
]

/** `BYDAY`-codes, geïndexeerd op `Date#getDay()` (0 = zondag). */
const BYDAY_CODES: readonly string[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** Volgorde waarin `BYDAY` wordt geschreven: maandag eerst, zondag laatst. */
const WEEKDAY_EXPORT_ORDER: readonly number[] = [1, 2, 3, 4, 5, 6, 0]

const FREQ_BY_NAME: Record<string, RecurrenceFreq> = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
}

const WEEKDAY_BY_CODE: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
}

/**
 * Eigenschappen die we bewust negeren zonder waarschuwing: ze zeggen niets over
 * de velden die dit domeinmodel kent.
 */
const SILENTLY_IGNORED = new Set<string>([
  'ATTACH',
  'ATTENDEE',
  'CLASS',
  'COMMENT',
  'CONTACT',
  'GEO',
  'ORGANIZER',
  'PRIORITY',
  'RELATED-TO',
  'RESOURCES',
  'SEQUENCE',
  'STATUS',
  'TRANSP',
  'URL',
])

/** Bovengrens op het aantal waarschuwingen, zodat een kapot bestand niet ontploft. */
const MAX_WARNINGS = 40

/** Bovengrens op het aantal VEVENTs dat één import oplevert. */
const MAX_EVENTS = 5000

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

/**
 * Bouwt een complete VCALENDAR-string: CRLF-regeleindes, regels gevouwen op
 * 75 octetten, tekstwaarden geëscaped volgens RFC 5545.
 */
export function eventsToIcs(events: CalendarEvent[], categories: Category[]): string {
  const categoryById = new Map<string, Category>()
  for (const category of categories) {
    if (category && typeof category.id === 'string') categoryById.set(category.id, category)
  }

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${escapeText(PRODID)}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(CALENDAR_NAME)}`,
  ]

  for (const event of events) {
    appendEvent(lines, event, categoryById.get(event.categoryId))
  }

  lines.push('END:VCALENDAR')

  return `${lines.map(foldLine).join(CRLF)}${CRLF}`
}

function appendEvent(lines: string[], event: CalendarEvent, category: Category | undefined): void {
  const start = parseLocal(event.start)
  if (Number.isNaN(start.getTime())) return

  const parsedEnd = parseLocal(event.end)
  const end =
    Number.isNaN(parsedEnd.getTime()) || parsedEnd.getTime() < start.getTime() ? start : parsedEnd

  lines.push('BEGIN:VEVENT')
  lines.push(`UID:${escapeText(`${event.id}@${UID_DOMAIN}`)}`)
  lines.push(`DTSTAMP:${compactUtcDateTime(stampFor(event))}`)

  if (event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${compactDate(start)}`)
    // DTEND is exclusief: de dag ná de laatste dag van het evenement.
    lines.push(`DTEND;VALUE=DATE:${compactDate(addDays(end, 1))}`)
  } else {
    lines.push(`DTSTART:${compactDateTime(start)}`)
    lines.push(`DTEND:${compactDateTime(end)}`)
  }

  lines.push(`SUMMARY:${escapeText(event.title)}`)
  lines.push(`DESCRIPTION:${escapeText(event.description)}`)
  lines.push(`LOCATION:${escapeText(event.location)}`)
  if (category) lines.push(`CATEGORIES:${escapeText(category.name)}`)

  const rrule = buildRrule(event.recurrence, event.allDay)
  if (rrule !== null) lines.push(`RRULE:${rrule}`)

  const exdate = buildExdate(event, start)
  if (exdate !== null) lines.push(exdate)

  lines.push('END:VEVENT')
}

/** DTSTAMP moet UTC zijn; we gebruiken `updatedAt` en vallen terug op nu. */
function stampFor(event: CalendarEvent): Date {
  for (const candidate of [event.updatedAt, event.createdAt]) {
    if (typeof candidate !== 'string' || candidate === '') continue
    const parsed = /[Zz]|[+-]\d{2}:?\d{2}$/.test(candidate)
      ? new Date(candidate)
      : parseLocal(candidate)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return new Date()
}

function buildRrule(recurrence: Recurrence | undefined, allDay: boolean): string | null {
  if (!recurrence || recurrence.freq === 'none') return null

  const parts: string[] = [`FREQ=${recurrence.freq.toUpperCase()}`]

  const interval = Math.floor(recurrence.interval)
  if (Number.isFinite(interval) && interval > 1) parts.push(`INTERVAL=${interval}`)

  if (recurrence.freq === 'weekly' && Array.isArray(recurrence.byWeekday)) {
    const unique = new Set(recurrence.byWeekday.filter((day) => day >= 0 && day <= 6))
    const codes: string[] = []
    for (const day of WEEKDAY_EXPORT_ORDER) {
      if (!unique.has(day)) continue
      const code = BYDAY_CODES[day]
      if (code !== undefined) codes.push(code)
    }
    if (codes.length > 0) parts.push(`BYDAY=${codes.join(',')}`)
  }

  const end: RecurrenceEnd | undefined = recurrence.end
  if (end && end.kind === 'until') {
    const until = parseLocal(end.until)
    if (!Number.isNaN(until.getTime())) {
      // `until` is inclusief de hele einddag; bij een getimed event schrijven we
      // daarom het laatste moment van die dag, in dezelfde (floating) vorm als DTSTART.
      parts.push(`UNTIL=${allDay ? compactDate(until) : `${compactDate(until)}T235959`}`)
    }
  } else if (end && end.kind === 'count') {
    const count = Math.floor(end.count)
    if (Number.isFinite(count) && count > 0) parts.push(`COUNT=${count}`)
  }

  return parts.join(';')
}

function buildExdate(event: CalendarEvent, start: Date): string | null {
  if (!Array.isArray(event.exceptions) || event.exceptions.length === 0) return null

  const values: string[] = []
  for (const exception of event.exceptions) {
    const day = parseLocal(exception)
    if (Number.isNaN(day.getTime())) continue
    if (event.allDay) {
      values.push(compactDate(day))
    } else {
      const at = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        start.getHours(),
        start.getMinutes(),
        start.getSeconds(),
        0,
      )
      values.push(compactDateTime(at))
    }
  }

  if (values.length === 0) return null
  return event.allDay
    ? `EXDATE;VALUE=DATE:${values.join(',')}`
    : `EXDATE:${values.join(',')}`
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

export interface IcsImportResult {
  events: CalendarEvent[]
  categories: Category[]
  warnings: string[]
}

/** Eén geparseerde eigenschapsregel: `NAAM;PARAM=waarde:waarde`. */
interface IcsProperty {
  name: string
  params: Map<string, string>
  value: string
}

/** Een datumwaarde uit het bestand, al omgerekend naar lokale tijd. */
interface IcsDateValue {
  date: Date
  dateOnly: boolean
}

/**
 * Parseert .ics-tekst. Onbekende of kapotte onderdelen leveren een waarschuwing
 * op in `warnings`; er wordt **nooit** een exception gegooid. Een volledig
 * onleesbaar bestand geeft `events: []` met een verklarende waarschuwing terug.
 *
 * Categorieën worden hoofdletterongevoelig op naam aan `existingCategories`
 * gekoppeld; een onbekende naam levert een nieuwe categorie op met een kleur uit
 * een vaste palet-rotatie. `categories` bevat de bestaande én de nieuwe.
 */
export function icsToEvents(text: string, existingCategories: Category[]): IcsImportResult {
  const existing: Category[] = Array.isArray(existingCategories) ? [...existingCategories] : []
  const categories: Category[] = [...existing]
  const warnings: string[] = []
  const seenWarnings = new Set<string>()
  let suppressedWarnings = 0

  const warn = (message: string, key?: string): void => {
    const dedupeKey = key ?? message
    if (seenWarnings.has(dedupeKey)) return
    seenWarnings.add(dedupeKey)
    if (warnings.length >= MAX_WARNINGS) {
      suppressedWarnings += 1
      return
    }
    warnings.push(message)
  }

  const finish = (events: CalendarEvent[]): IcsImportResult => {
    if (suppressedWarnings > 0) {
      warnings.push(`Nog ${suppressedWarnings} waarschuwing(en) weggelaten.`)
    }
    return { events, categories, warnings }
  }

  if (typeof text !== 'string' || text.trim() === '') {
    warn('Het bestand is leeg.')
    return finish([])
  }

  const categoryByName = new Map<string, Category>()
  for (const category of existing) {
    if (!category || typeof category.name !== 'string') continue
    categoryByName.set(category.name.trim().toLowerCase(), category)
  }

  let createdCategories = 0
  const resolveCategory = (name: string): Category => {
    const trimmed = name.trim()
    const key = trimmed.toLowerCase()
    const found = categoryByName.get(key)
    if (found) return found
    const color =
      IMPORT_PALETTE[(existing.length + createdCategories) % IMPORT_PALETTE.length] ?? '#3b82f6'
    const category: Category = {
      id: localId('cat', key, createdCategories),
      name: trimmed === '' ? FALLBACK_CATEGORY_NAME : trimmed,
      color,
    }
    createdCategories += 1
    categoryByName.set(key, category)
    categories.push(category)
    return category
  }

  const defaultCategory = (): Category => existing[0] ?? resolveCategory(FALLBACK_CATEGORY_NAME)

  const events: CalendarEvent[] = []
  let sawCalendar = false
  let truncated = false

  try {
    const lines = unfoldLines(text)
    let collected: IcsProperty[] | null = null
    let nestedDepth = 0

    for (const raw of lines) {
      if (raw.trim() === '') continue

      const property = parsePropertyLine(raw)
      if (!property) {
        warn('Een regel zonder geldige `naam:waarde`-vorm is overgeslagen.', 'malformed-line')
        continue
      }

      if (property.name === 'BEGIN') {
        const component = property.value.trim().toUpperCase()
        if (component === 'VCALENDAR' && nestedDepth === 0 && collected === null) {
          sawCalendar = true
          continue
        }
        if (component === 'VEVENT' && nestedDepth === 0 && collected === null) {
          collected = []
          continue
        }
        // Alles anders (VALARM, VTIMEZONE, VTODO, ...) slaan we in zijn geheel over.
        nestedDepth += 1
        continue
      }

      if (property.name === 'END') {
        const component = property.value.trim().toUpperCase()
        if (nestedDepth > 0) {
          nestedDepth -= 1
          continue
        }
        if (component === 'VEVENT') {
          if (collected === null) {
            warn('END:VEVENT zonder bijbehorende BEGIN:VEVENT is genegeerd.', 'stray-end-vevent')
            continue
          }
          if (events.length >= MAX_EVENTS) {
            truncated = true
            collected = null
            continue
          }
          const built = buildEvent(collected, events.length, resolveCategory, defaultCategory, warn)
          if (built) events.push(built)
          collected = null
          continue
        }
        if (component === 'VCALENDAR' && collected !== null) {
          warn('Een VEVENT werd niet afgesloten en is overgeslagen.', 'unterminated-vevent')
          collected = null
        }
        continue
      }

      if (nestedDepth > 0) continue
      if (collected !== null) collected.push(property)
    }

    if (collected !== null) {
      warn('Een VEVENT werd niet afgesloten en is overgeslagen.', 'unterminated-vevent')
    }
  } catch (error) {
    warn(`Het bestand kon niet worden gelezen: ${describeError(error)}`)
    return finish(events)
  }

  if (truncated) {
    warn(`Er zijn maximaal ${MAX_EVENTS} evenementen geïmporteerd; de rest is overgeslagen.`)
  }
  if (!sawCalendar) {
    warn('Geen BEGIN:VCALENDAR gevonden — dit lijkt geen iCalendar-bestand.')
  }
  if (events.length === 0) {
    warn('Er zijn geen evenementen (VEVENT) gevonden in dit bestand.')
  }

  return finish(events)
}

type WarnFn = (message: string, key?: string) => void

function buildEvent(
  properties: IcsProperty[],
  index: number,
  resolveCategory: (name: string) => Category,
  defaultCategory: () => Category,
  warn: WarnFn,
): CalendarEvent | null {
  let uid = ''
  let summary: string | null = null
  let description = ''
  let location = ''
  let dtStart: IcsDateValue | null = null
  let dtEnd: IcsDateValue | null = null
  let durationMs: number | null = null
  let recurrence: Recurrence | null = null
  let categoryName: string | null = null
  let createdAt: string | null = null
  let updatedAt: string | null = null
  const exceptions: LocalDate[] = []

  for (const property of properties) {
    switch (property.name) {
      case 'UID':
        uid = unescapeText(property.value)
        break
      case 'SUMMARY':
        summary = unescapeText(property.value)
        break
      case 'DESCRIPTION':
        description = unescapeText(property.value)
        break
      case 'LOCATION':
        location = unescapeText(property.value)
        break
      case 'DTSTART':
        dtStart = parseDateValue(property, warn)
        if (!dtStart) warn('Een VEVENT heeft een onleesbare DTSTART.', 'bad-dtstart')
        break
      case 'DTEND':
        dtEnd = parseDateValue(property, warn)
        if (!dtEnd) warn('Een VEVENT heeft een onleesbare DTEND.', 'bad-dtend')
        break
      case 'DURATION': {
        durationMs = parseDuration(property.value)
        if (durationMs === null) {
          warn(`Onleesbare DURATION "${property.value}" is genegeerd.`, 'bad-duration')
        }
        break
      }
      case 'RRULE':
        recurrence = parseRrule(property.value, warn)
        break
      case 'EXDATE': {
        for (const part of splitUnescaped(property.value, ',')) {
          const parsed = parseRawDate(part.trim())
          if (!parsed) {
            warn(`Onleesbare EXDATE "${part.trim()}" is genegeerd.`, 'bad-exdate')
            continue
          }
          const iso = toLocalDate(parsed.date)
          if (!exceptions.includes(iso)) exceptions.push(iso)
        }
        break
      }
      case 'CATEGORIES': {
        const first = splitUnescaped(property.value, ',')
          .map((part) => unescapeText(part).trim())
          .find((part) => part !== '')
        if (first !== undefined) categoryName = first
        break
      }
      case 'CREATED': {
        const parsed = parseRawDate(property.value.trim())
        if (parsed) createdAt = parsed.date.toISOString()
        break
      }
      case 'LAST-MODIFIED':
      case 'DTSTAMP': {
        const parsed = parseRawDate(property.value.trim())
        if (parsed && updatedAt === null) updatedAt = parsed.date.toISOString()
        break
      }
      case 'RDATE':
        warn('RDATE wordt niet ondersteund; die losse herhalingen zijn genegeerd.', 'rdate')
        break
      case 'RECURRENCE-ID':
        warn(
          'RECURRENCE-ID wordt niet ondersteund; een aangepaste losse verschijning is genegeerd.',
          'recurrence-id',
        )
        break
      default:
        if (!SILENTLY_IGNORED.has(property.name)) {
          warn(`Onbekende eigenschap "${property.name}" is genegeerd.`, `unknown:${property.name}`)
        }
        break
    }
  }

  if (!dtStart) {
    warn('Een VEVENT zonder bruikbare DTSTART is overgeslagen.', 'skipped-no-dtstart')
    return null
  }

  const allDay = dtStart.dateOnly
  const start = dtStart.date
  let startIso: LocalDateTime
  let endIso: LocalDateTime

  if (allDay) {
    const startDay = toLocalDate(start)
    let lastDay = start
    if (dtEnd) {
      // DTEND is exclusief: de laatste dag van het evenement is de dag ervóór.
      lastDay = addDays(dtEnd.date, -1)
    } else if (durationMs !== null) {
      lastDay = addDays(new Date(start.getTime() + durationMs), -1)
    }
    if (lastDay.getTime() < start.getTime()) lastDay = start
    startIso = `${startDay}T00:00`
    endIso = `${toLocalDate(lastDay)}T23:59`
  } else {
    let end = start
    if (dtEnd) end = dtEnd.date
    else if (durationMs !== null) end = new Date(start.getTime() + durationMs)
    if (end.getTime() < start.getTime()) {
      warn('Een VEVENT eindigde vóór zijn start; het einde is gelijkgetrokken.', 'end-before-start')
      end = start
    }
    startIso = toLocalDateTime(start)
    endIso = toLocalDateTime(end)
  }

  const category = categoryName === null ? defaultCategory() : resolveCategory(categoryName)
  const now = new Date().toISOString()
  const seed = uid !== '' ? uid : `${startIso}|${summary ?? ''}`

  return {
    id: localId('ics', seed, index),
    title: summary === null || summary.trim() === '' ? FALLBACK_TITLE : summary,
    description,
    location,
    allDay,
    start: startIso,
    end: endIso,
    categoryId: category.id,
    recurrence: recurrence ?? { freq: 'none', interval: 1, end: { kind: 'never' } },
    exceptions,
    createdAt: createdAt ?? updatedAt ?? now,
    updatedAt: updatedAt ?? createdAt ?? now,
  }
}

function parseRrule(value: string, warn: WarnFn): Recurrence | null {
  let freq: RecurrenceFreq | null = null
  let interval = 1
  let byWeekday: number[] | null = null
  let end: RecurrenceEnd = { kind: 'never' }

  for (const part of value.split(';')) {
    const trimmed = part.trim()
    if (trimmed === '') continue
    const eq = trimmed.indexOf('=')
    const key = (eq < 0 ? trimmed : trimmed.slice(0, eq)).trim().toUpperCase()
    const raw = eq < 0 ? '' : trimmed.slice(eq + 1).trim()

    switch (key) {
      case 'FREQ': {
        const mapped = FREQ_BY_NAME[raw.toUpperCase()]
        if (mapped === undefined) {
          warn(`Herhalingsfrequentie "${raw}" wordt niet ondersteund.`, `freq:${raw}`)
        } else {
          freq = mapped
        }
        break
      }
      case 'INTERVAL': {
        const parsed = Number.parseInt(raw, 10)
        if (Number.isFinite(parsed) && parsed >= 1) interval = parsed
        else warn(`Ongeldige INTERVAL "${raw}" in RRULE; 1 gebruikt.`, 'bad-interval')
        break
      }
      case 'COUNT': {
        const parsed = Number.parseInt(raw, 10)
        if (Number.isFinite(parsed) && parsed >= 1) end = { kind: 'count', count: parsed }
        else warn(`Ongeldige COUNT "${raw}" in RRULE; genegeerd.`, 'bad-count')
        break
      }
      case 'UNTIL': {
        const parsed = parseRawDate(raw)
        if (parsed) end = { kind: 'until', until: toLocalDate(parsed.date) }
        else warn(`Ongeldige UNTIL "${raw}" in RRULE; genegeerd.`, 'bad-until')
        break
      }
      case 'BYDAY': {
        const days: number[] = []
        for (const code of raw.split(',')) {
          const cleaned = code.trim().toUpperCase()
          if (cleaned === '') continue
          const positional = /^[+-]?\d+/.exec(cleaned)
          if (positional) {
            warn(
              'Een BYDAY met een positie (bv. "2MO") wordt niet ondersteund; de positie is genegeerd.',
              'positional-byday',
            )
          }
          const day = WEEKDAY_BY_CODE[cleaned.replace(/^[+-]?\d+/, '')]
          if (day === undefined) {
            warn(`Onbekende weekdag "${cleaned}" in BYDAY.`, `byday:${cleaned}`)
            continue
          }
          if (!days.includes(day)) days.push(day)
        }
        if (days.length > 0) byWeekday = days.sort((a, b) => a - b)
        break
      }
      case 'WKST':
        break
      default:
        warn(`RRULE-onderdeel "${key}" wordt niet ondersteund en is genegeerd.`, `rrule:${key}`)
        break
    }
  }

  if (freq === null) return null
  if (freq === 'weekly' && byWeekday !== null) {
    return { freq, interval, byWeekday, end }
  }
  if (byWeekday !== null) {
    warn('BYDAY geldt alleen bij een wekelijkse herhaling en is genegeerd.', 'byday-non-weekly')
  }
  return { freq, interval, end }
}

/* ------------------------------------------------------------------ */
/* Download                                                            */
/* ------------------------------------------------------------------ */

/**
 * Start een download van `contents` als `.ics`-bestand. Doet niets wanneer er
 * geen DOM of geen object-URL-ondersteuning is (server-side rendering, tests).
 */
export function downloadIcs(filename: string, contents: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return

  const safeName = filename.trim() === '' ? 'kalender.ics' : filename.trim()
  const name = safeName.toLowerCase().endsWith('.ics') ? safeName : `${safeName}.ics`

  const blob = new Blob([contents], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.rel = 'noopener'
  anchor.style.display = 'none'

  const parent = document.body ?? document.documentElement
  parent.appendChild(anchor)
  try {
    anchor.click()
  } finally {
    parent.removeChild(anchor)
    if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  }
}

/* ------------------------------------------------------------------ */
/* Tekst- en regelhulpmiddelen                                         */
/* ------------------------------------------------------------------ */

/** Escapet een TEXT-waarde volgens RFC 5545 §3.3.11. Backslash gaat eerst. */
function escapeText(value: string): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

/** Draait `escapeText()` om. Een onbekende escape levert het teken zelf op. */
function unescapeText(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charAt(i)
    if (ch !== '\\') {
      out += ch
      continue
    }
    const next = value.charAt(i + 1)
    if (next === '') {
      out += ch
      break
    }
    i += 1
    if (next === 'n' || next === 'N') out += '\n'
    else out += next
  }
  return out
}

/** Splitst op `separator`, maar niet op een geëscapete separator. */
function splitUnescaped(value: string, separator: string): string[] {
  const parts: string[] = []
  let current = ''
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charAt(i)
    if (ch === '\\' && i + 1 < value.length) {
      current += ch + value.charAt(i + 1)
      i += 1
      continue
    }
    if (ch === separator) {
      parts.push(current)
      current = ''
      continue
    }
    current += ch
  }
  parts.push(current)
  return parts
}

/** Splitst op `separator` buiten dubbele aanhalingstekens (parameterwaarden). */
function splitOutsideQuotes(value: string, separator: string): string[] {
  const parts: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charAt(i)
    if (ch === '"') {
      quoted = !quoted
      current += ch
      continue
    }
    if (ch === separator && !quoted) {
      parts.push(current)
      current = ''
      continue
    }
    current += ch
  }
  parts.push(current)
  return parts
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function byteLength(value: string): number {
  return textEncoder.encode(value).length
}

/**
 * Vouwt één logische regel op maximaal 75 **octetten** (UTF-8 bytes, niet
 * tekens). Vervolgregels beginnen met precies één spatie, die zelf meetelt voor
 * de 75. Er wordt nooit midden in een meerbyte-teken geknipt.
 */
function foldLine(line: string): string {
  if (byteLength(line) <= MAX_LINE_OCTETS) return line

  const bytes = textEncoder.encode(line)
  const pieces: string[] = []
  let offset = 0
  let budget = MAX_LINE_OCTETS

  while (offset < bytes.length) {
    let end = Math.min(offset + budget, bytes.length)
    if (end < bytes.length) {
      // Terug naar een tekengrens: vervolgbytes van UTF-8 zijn 10xxxxxx.
      while (end > offset + 1 && ((bytes[end] ?? 0) & 0xc0) === 0x80) end -= 1
    }
    pieces.push(textDecoder.decode(bytes.subarray(offset, end)))
    offset = end
    budget = MAX_LINE_OCTETS - 1
  }

  return pieces.join(`${CRLF} `)
}

/**
 * Ontvouwt de tekst: een regel die met een spatie of tab begint hoort bij de
 * vorige regel. Verwijdert ook een eventuele BOM.
 */
function unfoldLines(text: string): string[] {
  const normalized = text.replace(/^\uFEFF/, '')
  const lines: string[] = []
  for (const raw of normalized.split(/\r\n|\n|\r/)) {
    const isContinuation = raw.startsWith(' ') || raw.startsWith('\t')
    if (isContinuation && lines.length > 0) {
      lines[lines.length - 1] = `${lines[lines.length - 1] ?? ''}${raw.slice(1)}`
      continue
    }
    lines.push(raw)
  }
  return lines
}

/** Splitst `NAAM;PARAM=waarde:waarde` op. `null` bij een onbruikbare regel. */
function parsePropertyLine(raw: string): IcsProperty | null {
  let quoted = false
  let colon = -1
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw.charAt(i)
    if (ch === '"') {
      quoted = !quoted
      continue
    }
    if (ch === ':' && !quoted) {
      colon = i
      break
    }
  }
  if (colon < 0) return null

  const segments = splitOutsideQuotes(raw.slice(0, colon), ';')
  const name = (segments[0] ?? '').trim().toUpperCase()
  if (name === '' || !/^[A-Z0-9-]+$/.test(name)) return null

  const params = new Map<string, string>()
  for (let i = 1; i < segments.length; i += 1) {
    const segment = segments[i] ?? ''
    const eq = segment.indexOf('=')
    if (eq < 0) {
      params.set(segment.trim().toUpperCase(), '')
      continue
    }
    const key = segment.slice(0, eq).trim().toUpperCase()
    const rawValue = segment.slice(eq + 1).trim()
    const unquoted =
      rawValue.length >= 2 && rawValue.startsWith('"') && rawValue.endsWith('"')
        ? rawValue.slice(1, -1)
        : rawValue
    params.set(key, unquoted)
  }

  return { name, params, value: raw.slice(colon + 1) }
}

/* ------------------------------------------------------------------ */
/* Datumhulpmiddelen                                                   */
/* ------------------------------------------------------------------ */

function pad(value: number, length: number): string {
  return Math.abs(Math.trunc(value)).toString().padStart(length, '0')
}

/** `YYYYMMDD` in lokale tijd. */
function compactDate(d: Date): string {
  return `${pad(d.getFullYear(), 4)}${pad(d.getMonth() + 1, 2)}${pad(d.getDate(), 2)}`
}

/** `YYYYMMDDTHHMMSS` in lokale tijd, zonder `Z` (floating time). */
function compactDateTime(d: Date): string {
  return `${compactDate(d)}T${pad(d.getHours(), 2)}${pad(d.getMinutes(), 2)}${pad(d.getSeconds(), 2)}`
}

/** `YYYYMMDDTHHMMSSZ` in UTC; verplicht voor DTSTAMP. */
function compactUtcDateTime(d: Date): string {
  return (
    `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1, 2)}${pad(d.getUTCDate(), 2)}` +
    `T${pad(d.getUTCHours(), 2)}${pad(d.getUTCMinutes(), 2)}${pad(d.getUTCSeconds(), 2)}Z`
  )
}

const ICS_DATE_PATTERN = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/

/**
 * Leest een ruwe `DATE`- of `DATE-TIME`-waarde. Een `Z`-suffix betekent UTC en
 * wordt omgerekend naar lokale tijd; zonder suffix geldt de waarde als lokale
 * (floating) tijd.
 */
function parseRawDate(value: string, forceDateOnly = false): IcsDateValue | null {
  const match = ICS_DATE_PATTERN.exec(value.trim())
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hasTime = match[4] !== undefined
  const hours = match[4] === undefined ? 0 : Number(match[4])
  const minutes = match[5] === undefined ? 0 : Number(match[5])
  const seconds = match[6] === undefined ? 0 : Number(match[6])
  const utc = match[7] !== undefined

  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  if (hours > 23 || minutes > 59 || seconds > 60) return null

  const date = utc
    ? new Date(Date.UTC(year, month - 1, day, hours, minutes, Math.min(seconds, 59)))
    : new Date(year, month - 1, day, hours, minutes, Math.min(seconds, 59), 0)
  if (utc && year >= 0 && year < 100) date.setUTCFullYear(year)
  if (!utc && year >= 0 && year < 100) date.setFullYear(year)
  if (Number.isNaN(date.getTime())) return null

  // Een overloop zoals 20260230 herkennen we aan de verschoven maand.
  if (!utc && (date.getMonth() !== month - 1 || date.getDate() !== day)) return null
  if (utc && (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)) return null

  return { date, dateOnly: forceDateOnly || !hasTime }
}

/** Leest DTSTART/DTEND inclusief parameters (`VALUE=DATE`, `TZID`). */
function parseDateValue(property: IcsProperty, warn: WarnFn): IcsDateValue | null {
  const valueType = (property.params.get('VALUE') ?? '').toUpperCase()
  const tzid = property.params.get('TZID')
  if (tzid !== undefined && tzid !== '' && tzid.toUpperCase() !== 'UTC') {
    warn(
      `Tijdzone "${tzid}" kan niet worden omgerekend; de tijd is als lokale tijd overgenomen.`,
      `tzid:${tzid}`,
    )
  }
  return parseRawDate(property.value, valueType === 'DATE')
}

const DURATION_PATTERN = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

/** Leest een ISO-8601 duur (`P1D`, `PT1H30M`) als milliseconden. */
function parseDuration(value: string): number | null {
  const trimmed = value.trim().toUpperCase()
  if (trimmed.startsWith('-')) return null
  const match = DURATION_PATTERN.exec(trimmed.startsWith('+') ? trimmed.slice(1) : trimmed)
  if (!match) return null
  if (match.slice(1).every((group) => group === undefined)) return null

  const weeks = Number(match[1] ?? 0)
  const days = Number(match[2] ?? 0)
  const hours = Number(match[3] ?? 0)
  const minutes = Number(match[4] ?? 0)
  const seconds = Number(match[5] ?? 0)

  return ((weeks * 7 + days) * 24 * 3600 + hours * 3600 + minutes * 60 + seconds) * 1000
}

/* ------------------------------------------------------------------ */
/* Identiteiten                                                        */
/* ------------------------------------------------------------------ */

/** FNV-1a, 32 bits. Puur lokaal, zodat deze module niet van storage afhangt. */
function hash32(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

/** Deterministische id op basis van een seed plus een oplopende teller. */
function localId(prefix: string, seed: string, counter: number): string {
  return `${prefix}-${hash32(seed)}-${counter.toString(36)}`
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
