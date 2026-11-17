/**
 * Persistentie van de kalenderstaat.
 *
 * Deze module is de enige plek die `localStorage` aanraakt. Alles eromheen is
 * defensief: opgeslagen data kan van een oudere versie komen, met de hand zijn
 * aangepast of uit een import komen, dus wordt élk veld gecontroleerd voordat
 * het de app in gaat. Eén kapot evenement gooit nooit de hele agenda weg — het
 * evenement sneuvelt, de rest blijft.
 *
 * `localStorage` kan bovendien volledig ontbreken (server-side render) of bij
 * elke aanroep gooien (privénavigatie, volle quota). Daarom zit iedere toegang
 * in een `try`/`catch` en faalt opslaan stil met een waarschuwing.
 */

import type {
  CalendarEvent,
  CalendarState,
  Category,
  CategoryId,
  LocalDate,
  LocalDateTime,
  Recurrence,
  RecurrenceEnd,
  RecurrenceFreq,
} from '../types'
import { addDays, parseLocal, startOfDay, startOfWeek, toLocalDate, toLocalDateTime } from './date'

/** Sleutel waaronder de volledige staat als JSON in `localStorage` staat. */
export const STORAGE_KEY = 'evenementenkalender.v1'

/** Vaste categorie-id's, zodat de demostaat en herstelde data stabiel blijven. */
const CATEGORY_IDS = {
  werk: 'cat_werk',
  persoonlijk: 'cat_persoonlijk',
  verjaardag: 'cat_verjaardag',
  feest: 'cat_feest',
  vakantie: 'cat_vakantie',
} as const

/**
 * Startcategorieën. De kleuren liggen bewust in het middengebied van hun tint:
 * donker genoeg voor witte achtergronden, licht genoeg voor het donkere thema,
 * en onderling goed te onderscheiden (blauw, groen, roze, amber, violet).
 */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: CATEGORY_IDS.werk, name: 'Werk', color: '#3b82f6' },
  { id: CATEGORY_IDS.persoonlijk, name: 'Persoonlijk', color: '#10b981' },
  { id: CATEGORY_IDS.verjaardag, name: 'Verjaardag', color: '#ec4899' },
  { id: CATEGORY_IDS.feest, name: 'Feest', color: '#f59e0b' },
  { id: CATEGORY_IDS.vakantie, name: 'Vakantie', color: '#7c3aed' },
]

/** Reservekleuren voor categorieën die met een onbruikbare kleur binnenkomen. */
const FALLBACK_COLORS: readonly string[] = [
  '#3b82f6',
  '#10b981',
  '#ec4899',
  '#f59e0b',
  '#7c3aed',
  '#ef4444',
  '#06b6d4',
  '#84cc16',
]

const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

const RECURRENCE_FREQS: readonly RecurrenceFreq[] = ['none', 'daily', 'weekly', 'monthly', 'yearly']

/** Standaardduur (minuten) voor een evenement waarvan het einde onbruikbaar is. */
const DEFAULT_DURATION_MINUTES = 60

/** Teller voor de terugvaloptie van `createId` wanneer `crypto.randomUUID` ontbreekt. */
let idCounter = 0

/**
 * Botsingsvrij id zonder externe dependency.
 *
 * Gebruikt `crypto.randomUUID()` als de omgeving die heeft; anders een
 * combinatie van tijdstempel, oplopende teller en toeval, wat binnen één
 * sessie gegarandeerd uniek is.
 */
export function createId(prefix?: string): string {
  const safePrefix = prefix === undefined || prefix === '' ? 'id' : prefix
  const webCrypto: Crypto | undefined = typeof globalThis.crypto === 'undefined' ? undefined : globalThis.crypto

  if (webCrypto !== undefined && typeof webCrypto.randomUUID === 'function') {
    return `${safePrefix}_${webCrypto.randomUUID()}`
  }

  idCounter += 1
  const time = Date.now().toString(36)
  const seq = idCounter.toString(36)
  const random = Math.random().toString(36).slice(2, 10)
  return `${safePrefix}_${time}${seq}${random}`
}

/* ------------------------------------------------------------------ *
 * Validatie
 * ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

/** Leest een lokale datum+tijd en normaliseert naar `'YYYY-MM-DDTHH:mm'`. */
function readDateTime(value: unknown): LocalDateTime | null {
  if (typeof value !== 'string') return null
  const parsed = parseLocal(value.trim())
  if (Number.isNaN(parsed.getTime())) return null
  return toLocalDateTime(parsed)
}

/** Leest een lokale datum en normaliseert naar `'YYYY-MM-DD'`. */
function readDate(value: unknown): LocalDate | null {
  if (typeof value !== 'string') return null
  const parsed = parseLocal(value.trim())
  if (Number.isNaN(parsed.getTime())) return null
  return toLocalDate(parsed)
}

function timeOf(value: LocalDateTime): number {
  return parseLocal(value).getTime()
}

function shiftMinutes(value: LocalDateTime, minutes: number): LocalDateTime {
  return toLocalDateTime(new Date(timeOf(value) + minutes * 60_000))
}

function startOfDayString(value: LocalDateTime): LocalDateTime {
  return `${value.slice(0, 10)}T00:00`
}

function endOfDayString(value: LocalDateTime): LocalDateTime {
  return `${value.slice(0, 10)}T23:59`
}

function normalizeColor(value: unknown, index: number): string {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (HEX_COLOR_PATTERN.test(trimmed)) return trimmed.toLowerCase()
  }
  return FALLBACK_COLORS[index % FALLBACK_COLORS.length] ?? '#3b82f6'
}

function cloneCategories(categories: readonly Category[]): Category[] {
  return categories.map((category) => ({ ...category }))
}

/**
 * Categorieën uit onbekende data. Een categorie zonder bruikbaar id verdwijnt;
 * een ontbrekende naam of kapotte kleur wordt hersteld. Levert nooit een lege
 * lijst op, want elk evenement moet naar een bestaande categorie kunnen wijzen.
 */
function sanitizeCategories(raw: unknown): Category[] {
  if (!Array.isArray(raw)) return cloneCategories(DEFAULT_CATEGORIES)

  const result: Category[] = []
  const seen = new Set<CategoryId>()

  for (const entry of raw) {
    if (!isRecord(entry)) continue
    if (typeof entry.id !== 'string') continue

    const id = entry.id.trim()
    if (id === '' || seen.has(id)) continue

    const rawName = typeof entry.name === 'string' ? entry.name.trim() : ''
    seen.add(id)
    result.push({
      id,
      name: rawName === '' ? 'Naamloze categorie' : rawName,
      color: normalizeColor(entry.color, result.length),
    })
  }

  return result.length > 0 ? result : cloneCategories(DEFAULT_CATEGORIES)
}

function sanitizeInterval(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1
  const whole = Math.floor(raw)
  return whole < 1 ? 1 : whole
}

/** Weekdagen 0 (zondag) t/m 6 (zaterdag), ontdubbeld en gesorteerd. */
function sanitizeByWeekday(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []

  const days = new Set<number>()
  for (const entry of raw) {
    if (typeof entry !== 'number' || !Number.isFinite(entry)) continue
    const day = Math.floor(entry)
    if (day < 0 || day > 6) continue
    days.add(day)
  }

  return [...days].sort((a, b) => a - b)
}

function sanitizeRecurrenceEnd(raw: unknown): RecurrenceEnd {
  if (!isRecord(raw)) return { kind: 'never' }

  if (raw.kind === 'until') {
    const until = readDate(raw.until)
    return until === null ? { kind: 'never' } : { kind: 'until', until }
  }

  if (raw.kind === 'count') {
    const count = raw.count
    if (typeof count !== 'number' || !Number.isFinite(count)) return { kind: 'never' }
    const whole = Math.floor(count)
    return whole < 1 ? { kind: 'never' } : { kind: 'count', count: whole }
  }

  return { kind: 'never' }
}

function sanitizeRecurrence(raw: unknown): Recurrence {
  if (!isRecord(raw)) return noRecurrence()

  const freq = RECURRENCE_FREQS.find((candidate) => candidate === raw.freq)
  if (freq === undefined || freq === 'none') return noRecurrence()

  const recurrence: Recurrence = {
    freq,
    interval: sanitizeInterval(raw.interval),
    end: sanitizeRecurrenceEnd(raw.end),
  }

  if (freq === 'weekly') {
    const byWeekday = sanitizeByWeekday(raw.byWeekday)
    if (byWeekday.length > 0) recurrence.byWeekday = byWeekday
  }

  return recurrence
}

function noRecurrence(): Recurrence {
  return { freq: 'none', interval: 1, end: { kind: 'never' } }
}

/** Uitzonderingen worden altijd een (ontdubbelde) array van `LocalDate`-strings. */
function sanitizeExceptions(raw: unknown): LocalDate[] {
  const entries = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []

  const dates = new Set<LocalDate>()
  for (const entry of entries) {
    const date = readDate(entry)
    if (date !== null) dates.add(date)
  }

  return [...dates].sort()
}

/**
 * Eén evenement uit onbekende data. Levert `null` op wanneer het evenement
 * fundamenteel onbruikbaar is (geen object, geen titel, geen leesbare start);
 * al het andere wordt hersteld.
 */
function sanitizeEvent(raw: unknown, categories: Category[], fallbackCategoryId: CategoryId): CalendarEvent | null {
  if (!isRecord(raw)) return null

  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  if (title === '') return null

  const start = readDateTime(raw.start)
  if (start === null) return null

  const allDay = raw.allDay === true
  const rawEnd = readDateTime(raw.end)

  // Een hele-dag-event loopt per afspraak (zie `types.ts`) van T00:00 op de
  // startdag tot T23:59 op de einddag; een gewoon event houdt zijn tijden.
  const normalizedStart = allDay ? startOfDayString(start) : start
  const usableEnd = rawEnd !== null && timeOf(rawEnd) >= timeOf(normalizedStart) ? rawEnd : null
  const normalizedEnd =
    usableEnd !== null
      ? allDay
        ? endOfDayString(usableEnd)
        : usableEnd
      : allDay
        ? endOfDayString(normalizedStart)
        : shiftMinutes(normalizedStart, DEFAULT_DURATION_MINUTES)

  const rawCategoryId = typeof raw.categoryId === 'string' ? raw.categoryId.trim() : ''
  const categoryId = categories.some((category) => category.id === rawCategoryId)
    ? rawCategoryId
    : fallbackCategoryId

  const rawId = typeof raw.id === 'string' ? raw.id.trim() : ''
  const stamp = new Date().toISOString()

  return {
    id: rawId === '' ? createId('evt') : rawId,
    title,
    description: readString(raw.description, ''),
    location: readString(raw.location, ''),
    allDay,
    start: normalizedStart,
    end: normalizedEnd,
    categoryId,
    recurrence: sanitizeRecurrence(raw.recurrence),
    exceptions: sanitizeExceptions(raw.exceptions),
    createdAt: readString(raw.createdAt, stamp),
    updatedAt: readString(raw.updatedAt, stamp),
  }
}

/**
 * Valideert en normaliseert onbekende data uit `localStorage` of een import.
 *
 * Geeft `null` terug wanneer de invoer fundamenteel onbruikbaar is: geen
 * object, of zonder `events`-array. Alles wat daarna nog misgaat wordt
 * hersteld: kapotte evenementen verdwijnen, ontbrekende velden krijgen een
 * standaardwaarde en verwijzingen naar onbekende categorieën vallen terug op
 * de eerste categorie. Dubbele evenement-id's worden ontdubbeld, zodat React
 * altijd stabiele sleutels heeft.
 */
export function sanitizeState(raw: unknown): CalendarState | null {
  if (!isRecord(raw)) return null
  if (!Array.isArray(raw.events)) return null

  const categories = sanitizeCategories(raw.categories)
  const first = categories[0]
  if (first === undefined) return null
  const fallbackCategoryId = first.id

  const events: CalendarEvent[] = []
  const seen = new Set<string>()

  for (const entry of raw.events) {
    const event = sanitizeEvent(entry, categories, fallbackCategoryId)
    if (event === null) continue
    if (seen.has(event.id)) event.id = createId('evt')
    seen.add(event.id)
    events.push(event)
  }

  return { events, categories }
}

/* ------------------------------------------------------------------ *
 * Demostaat
 * ------------------------------------------------------------------ */

/** `'YYYY-MM-DDTHH:mm'` op de kalenderdag van `day`, DST-veilig. */
function at(day: Date, hours: number, minutes: number): LocalDateTime {
  return toLocalDateTime(new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0))
}

function wholeDayStart(day: Date): LocalDateTime {
  return `${toLocalDate(day)}T00:00`
}

function wholeDayEnd(day: Date): LocalDateTime {
  return `${toLocalDate(day)}T23:59`
}

/**
 * Realistische voorbeeldagenda rond de huidige datum, zodat een lege installatie
 * meteen iets laat zien: een wekelijkse reeks, een reeks op twee weekdagen met
 * een overgeslagen keer, een hele dag vrij, een jaarlijkse verjaardag, een
 * meerdaagse conferentie en een maandelijkse reeks met een einde.
 */
function createDemoState(): CalendarState {
  const now = new Date()
  const today = startOfDay(now)
  const weekStart = startOfWeek(now)
  const stamp = now.toISOString()
  const categories = cloneCategories(DEFAULT_CATEGORIES)

  const conferenceStart = addDays(today, 16)
  const conferenceEnd = addDays(today, 17)

  const drafts: ReadonlyArray<Omit<CalendarEvent, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'evt_demo_teamoverleg',
      title: 'Wekelijks teamoverleg',
      description: 'Voortgang, blokkades en planning voor de komende week.',
      location: 'Vergaderzaal Noord',
      allDay: false,
      start: at(weekStart, 9, 30),
      end: at(weekStart, 10, 15),
      categoryId: CATEGORY_IDS.werk,
      recurrence: { freq: 'weekly', interval: 1, byWeekday: [1], end: { kind: 'never' } },
      exceptions: [],
    },
    {
      id: 'evt_demo_sportschool',
      title: 'Sportschool',
      description: 'Kracht- en conditietraining.',
      location: 'Sportcentrum De Hoek',
      allDay: false,
      start: at(addDays(weekStart, 1), 18, 30),
      end: at(addDays(weekStart, 1), 19, 30),
      categoryId: CATEGORY_IDS.persoonlijk,
      recurrence: { freq: 'weekly', interval: 1, byWeekday: [2, 4], end: { kind: 'never' } },
      exceptions: [toLocalDate(addDays(weekStart, 10))],
    },
    {
      id: 'evt_demo_sprintreview',
      title: 'Sprintreview',
      description: 'Demo van de afgeronde stories aan de opdrachtgever.',
      location: 'Online — videovergadering',
      allDay: false,
      start: at(addDays(today, 2), 15, 0),
      end: at(addDays(today, 2), 16, 30),
      categoryId: CATEGORY_IDS.werk,
      recurrence: noRecurrence(),
      exceptions: [],
    },
    {
      id: 'evt_demo_tandarts',
      title: 'Tandarts — halfjaarlijkse controle',
      description: '',
      location: 'Tandartspraktijk Van Dijk, Hoofdstraat 12',
      allDay: false,
      start: at(addDays(today, 3), 8, 15),
      end: at(addDays(today, 3), 9, 0),
      categoryId: CATEGORY_IDS.persoonlijk,
      recurrence: noRecurrence(),
      exceptions: [],
    },
    {
      id: 'evt_demo_borrel',
      title: 'Verjaardagsborrel Joost',
      description: 'Cadeau niet vergeten mee te nemen.',
      location: 'Café De Zwaan',
      allDay: false,
      start: at(addDays(today, 5), 20, 0),
      end: at(addDays(today, 5), 23, 30),
      categoryId: CATEGORY_IDS.feest,
      recurrence: noRecurrence(),
      exceptions: [],
    },
    {
      id: 'evt_demo_vakantiedag',
      title: 'Vakantiedag',
      description: 'Vrij opgenomen — geen afspraken inplannen.',
      location: '',
      allDay: true,
      start: wholeDayStart(addDays(today, 9)),
      end: wholeDayEnd(addDays(today, 9)),
      categoryId: CATEGORY_IDS.vakantie,
      recurrence: noRecurrence(),
      exceptions: [],
    },
    {
      id: 'evt_demo_verjaardag',
      title: 'Verjaardag Sanne',
      description: 'Elk jaar op dezelfde dag.',
      location: '',
      allDay: true,
      start: wholeDayStart(addDays(today, 12)),
      end: wholeDayEnd(addDays(today, 12)),
      categoryId: CATEGORY_IDS.verjaardag,
      recurrence: { freq: 'yearly', interval: 1, end: { kind: 'never' } },
      exceptions: [],
    },
    {
      id: 'evt_demo_conferentie',
      title: 'Conferentie Frontend Nederland',
      description: 'Tweedaags programma met workshops; laptop meenemen.',
      location: 'Jaarbeurs, Utrecht',
      allDay: false,
      start: at(conferenceStart, 9, 0),
      end: at(conferenceEnd, 17, 0),
      categoryId: CATEGORY_IDS.werk,
      recurrence: noRecurrence(),
      exceptions: [],
    },
    {
      id: 'evt_demo_boekenclub',
      title: 'Boekenclub',
      description: 'Maandelijkse bespreking van het gekozen boek.',
      location: 'Bij Marieke thuis',
      allDay: false,
      start: at(addDays(today, 21), 20, 0),
      end: at(addDays(today, 21), 22, 0),
      categoryId: CATEGORY_IDS.persoonlijk,
      recurrence: { freq: 'monthly', interval: 1, end: { kind: 'count', count: 12 } },
      exceptions: [],
    },
  ]

  return {
    events: drafts.map((draft) => ({ ...draft, createdAt: stamp, updatedAt: stamp })),
    categories,
  }
}

/* ------------------------------------------------------------------ *
 * localStorage
 * ------------------------------------------------------------------ */

/** Ruwe waarde uit `localStorage`, of `null` als die er niet is of gooit. */
function readRaw(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/**
 * Leest de opgeslagen staat. Ontbreekt die, of is hij onbruikbaar, dan komt er
 * een demostaat terug zodat de app nooit leeg opstart. Een bewust leeggemaakte
 * agenda (wél opgeslagen, maar zonder evenementen) blijft leeg.
 */
export function loadState(): CalendarState {
  const raw = readRaw()
  if (raw === null) return createDemoState()

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return createDemoState()
  }

  return sanitizeState(parsed) ?? createDemoState()
}

/**
 * Schrijft de staat weg. Mislukt dat — geen `localStorage`, volle quota,
 * privénavigatie — dan blijft de app gewoon werken en verschijnt er alleen een
 * waarschuwing in de console.
 */
export function saveState(state: CalendarState): void {
  try {
    if (typeof localStorage === 'undefined') {
      console.warn('localStorage is niet beschikbaar; de kalender wordt niet bewaard.')
      return
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch (error) {
    console.warn('Opslaan van de kalender is mislukt; de wijzigingen blijven alleen in dit tabblad staan.', error)
  }
}
