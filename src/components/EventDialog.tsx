import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type {
  ChangeEvent,
  CSSProperties,
  FocusEvent as ReactFocusEvent,
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import type {
  CalendarEvent,
  Category,
  CategoryId,
  EventDraft,
  LocalDate,
  Recurrence,
  RecurrenceEnd,
  RecurrenceFreq,
} from '../types'
import {
  WEEKDAY_LABELS_LONG,
  WEEKDAY_LABELS_SHORT,
  addDays,
  addMonths,
  formatDayLong,
  parseLocal,
  startOfDay,
  toLocalDate,
} from '../lib/date'
import { describeRecurrence, isRecurring } from '../lib/recurrence'
import { ConfirmDialog } from './ConfirmDialog'
import { Modal } from './Modal'
import './EventDialog.css'

export interface EventDialogProps {
  open: boolean
  /** Bestaand event bij bewerken, anders undefined. */
  event: CalendarEvent | undefined
  /** Voorgestelde startdatum/-tijd voor een nieuw event. */
  initialDate: Date
  categories: Category[]
  onSave(draft: EventDraft): void
  onDelete(event: CalendarEvent): void
  /** Alleen deze ene verschijning uit een reeks verwijderen. */
  onDeleteOccurrence(event: CalendarEvent, date: LocalDate): void
  onClose(): void
  /** Gevuld wanneer er op een verschijning van een reeks is geklikt. */
  occurrenceDate: LocalDate | undefined
}

/* ========================================================================== */
/* Constanten                                                                 */
/* ========================================================================== */

const MINUTES_PER_DAY = 1440
/** Laatste minuut van de dag: 23:59. Het einde van een hele-dag-event. */
const LAST_MINUTE_OF_DAY = MINUTES_PER_DAY - 1
const DEFAULT_DURATION_MINUTES = 60
const QUARTER_MINUTES = 15
const DEFAULT_START_TIME = '09:00'
const DEFAULT_END_TIME = '10:00'
const ALL_DAY_START = '00:00'
const ALL_DAY_END = '23:59'
/** Voorstel voor 'tot datum' wanneer de gebruiker die einde-optie kiest. */
const DEFAULT_UNTIL_MONTHS = 3
const DEFAULT_COUNT = 10
const MAX_INTERVAL = 999
const MAX_COUNT = 999
/** De omschrijving groeit mee tot deze hoogte (px) en scrollt daarna. */
const DESCRIPTION_MIN_HEIGHT = 80
const DESCRIPTION_MAX_HEIGHT = 224
const UNTITLED = '(naamloos)'

/** Stilte (ms) voordat de herhalingssamenvatting wordt aangekondigd. */
const SUMMARY_ANNOUNCE_DELAY_MS = 500

const TITLE_REQUIRED = 'Geef het evenement een titel'
const END_BEFORE_START = 'Het einde ligt vóór de start'
const START_INVALID = 'Vul een geldige startdatum en -tijd in'
const END_INVALID = 'Vul een geldige einddatum en -tijd in'
const UNTIL_INVALID = 'Kies een geldige einddatum voor de herhaling'
const UNTIL_BEFORE_START = 'De herhaling eindigt vóór de startdatum'
const COUNT_INVALID = 'Vul in na hoeveel keer de reeks stopt (minstens 1)'

/* ========================================================================== */
/* Tijdrekenen                                                                */
/* ========================================================================== */

/**
 * Een tijdstip als kalenderdag + minuten op de wandklok. Er wordt bewust niet
 * met milliseconden gerekend: alleen zo blijft een duur van "een uur" ook rond
 * een zomertijdovergang een uur op de klok, precies zoals het domeinmodel
 * (lokale tijd zonder tijdzone) het bedoelt.
 */
interface Moment {
  /** Middernacht van de betrokken kalenderdag. */
  day: Date
  /** Minuten sinds middernacht, 0 t/m 1439. */
  minutes: number
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value)
}

/** `'HH:mm'` → minuten sinds middernacht; `null` bij onleesbare invoer. */
function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim())
  if (match === null) return null
  const hourPart = match[1]
  const minutePart = match[2]
  if (hourPart === undefined || minutePart === undefined) return null
  const hours = Number(hourPart)
  const minutes = Number(minutePart)
  if (hours > 23 || minutes > 59) return null
  return hours * 60 + minutes
}

/** Minuten sinds middernacht → `'HH:mm'`. */
function formatTime(minutes: number): string {
  const normalized = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`
}

/**
 * Doorlopend dagnummer, puur uit de kalendervelden berekend. Ongevoelig voor
 * zomertijd, want er wordt niet met lokale milliseconden gedeeld.
 */
function dayNumber(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)
}

function momentOf(d: Date): Moment {
  return { day: startOfDay(d), minutes: d.getHours() * 60 + d.getMinutes() }
}

function momentDate(m: Moment): LocalDate {
  return toLocalDate(m.day)
}

function momentTime(m: Moment): string {
  return formatTime(m.minutes)
}

/** `'YYYY-MM-DD'` + `'HH:mm'` → moment; `null` als een van beide onleesbaar is. */
function toMoment(date: LocalDate, time: string): Moment | null {
  const day = parseLocal(date)
  if (Number.isNaN(day.getTime())) return null
  const minutes = parseTime(time)
  if (minutes === null) return null
  return { day, minutes }
}

/** Verschil `a - b` in minuten op de wandklok. */
function diffMinutes(a: Moment, b: Moment): number {
  return (dayNumber(a.day) - dayNumber(b.day)) * MINUTES_PER_DAY + a.minutes - b.minutes
}

/** `minutes` minuten na `base`, met overloop naar een volgende/vorige dag. */
function shift(base: Moment, minutes: number): Moment {
  const total = base.minutes + minutes
  const dayOffset = Math.floor(total / MINUTES_PER_DAY)
  return {
    day: dayOffset === 0 ? base.day : addDays(base.day, dayOffset),
    minutes: total - dayOffset * MINUTES_PER_DAY,
  }
}

/** Naar boven afgerond op het kwartier; een exact kwartier blijft staan. */
function roundToQuarter(d: Date): Moment {
  const minutes = d.getHours() * 60 + d.getMinutes()
  const onQuarter = minutes % QUARTER_MINUTES === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0
  const rounded = onQuarter ? minutes : Math.ceil(minutes / QUARTER_MINUTES) * QUARTER_MINUTES
  return shift({ day: startOfDay(d), minutes: 0 }, rounded)
}

/* ========================================================================== */
/* Formulierstaat                                                             */
/* ========================================================================== */

type RecurrenceEndKind = RecurrenceEnd['kind']

interface FormState {
  title: string
  categoryId: CategoryId
  allDay: boolean
  startDate: LocalDate
  startTime: string
  endDate: LocalDate
  endTime: string
  location: string
  description: string
  freq: RecurrenceFreq
  /** Als tekst, zodat het veld tijdens het typen leeg mag zijn. */
  interval: string
  /** Zondag-geïndexeerd (0 = zondag), net als `Recurrence.byWeekday`. */
  byWeekday: number[]
  endKind: RecurrenceEndKind
  until: LocalDate
  /** Als tekst, zodat het veld tijdens het typen leeg mag zijn. */
  count: string
}

interface FormErrors {
  title: string | null
  start: string | null
  end: string | null
  recurrenceEnd: string | null
}

const NO_ERRORS: FormErrors = { title: null, start: null, end: null, recurrenceEnd: null }

type DeleteMode = 'none' | 'confirm' | 'choice'

function isFreq(value: unknown): value is RecurrenceFreq {
  return (
    value === 'none' ||
    value === 'daily' ||
    value === 'weekly' ||
    value === 'monthly' ||
    value === 'yearly'
  )
}

function isEndKind(value: unknown): value is RecurrenceEndKind {
  return value === 'never' || value === 'until' || value === 'count'
}

/** Gehele weekdagen 0 t/m 6, ontdubbeld en oplopend. */
function normalizeWeekdays(value: number[] | undefined): number[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<number>()
  for (const entry of value) {
    if (typeof entry !== 'number' || !Number.isInteger(entry)) continue
    if (entry < 0 || entry > 6) continue
    seen.add(entry)
  }
  return Array.from(seen).sort((a, b) => a - b)
}

/** Positief geheel getal uit een tekstveld; `null` als dat er niet in staat. */
function parsePositiveInt(value: string, max: number): number | null {
  const trimmed = value.trim()
  if (trimmed === '') return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) return null
  const whole = Math.floor(parsed)
  if (whole < 1) return null
  return Math.min(whole, max)
}

/** Bouwt de beginstaat van het formulier uit een bestaand event of `initialDate`. */
function createForm(
  event: CalendarEvent | undefined,
  initialDate: Date,
  categories: Category[],
): FormState {
  const anchor = Number.isNaN(initialDate.getTime()) ? new Date() : initialDate
  const allDay = event?.allDay ?? false

  let start = roundToQuarter(anchor)
  let end = shift(start, DEFAULT_DURATION_MINUTES)

  if (event !== undefined) {
    const parsedStart = parseLocal(event.start)
    if (!Number.isNaN(parsedStart.getTime())) {
      start = momentOf(parsedStart)
      end = shift(start, allDay ? LAST_MINUTE_OF_DAY : DEFAULT_DURATION_MINUTES)
      const parsedEnd = parseLocal(event.end)
      if (!Number.isNaN(parsedEnd.getTime())) {
        const candidate = momentOf(parsedEnd)
        if (diffMinutes(candidate, start) >= 0) end = candidate
      }
    }
  }

  if (allDay) {
    start = { day: start.day, minutes: 0 }
    end = { day: end.day, minutes: LAST_MINUTE_OF_DAY }
  }

  const recurrence = event?.recurrence
  const freq: RecurrenceFreq = isFreq(recurrence?.freq) ? recurrence.freq : 'none'

  const rawInterval = Number(recurrence?.interval)
  const interval =
    Number.isFinite(rawInterval) && rawInterval >= 1
      ? String(Math.min(Math.floor(rawInterval), MAX_INTERVAL))
      : '1'

  const storedWeekdays = normalizeWeekdays(recurrence?.byWeekday)
  const byWeekday =
    freq === 'weekly' && storedWeekdays.length > 0 ? storedWeekdays : [start.day.getDay()]

  const recurrenceEnd = recurrence?.end
  const endKind: RecurrenceEndKind = isEndKind(recurrenceEnd?.kind) ? recurrenceEnd.kind : 'never'

  const storedUntil = recurrenceEnd?.kind === 'until' ? recurrenceEnd.until : undefined
  const until =
    storedUntil !== undefined && !Number.isNaN(parseLocal(storedUntil).getTime())
      ? toLocalDate(parseLocal(storedUntil))
      : toLocalDate(addMonths(start.day, DEFAULT_UNTIL_MONTHS))

  const storedCount = recurrenceEnd?.kind === 'count' ? Number(recurrenceEnd.count) : Number.NaN
  const count =
    Number.isFinite(storedCount) && storedCount >= 1
      ? String(Math.min(Math.floor(storedCount), MAX_COUNT))
      : String(DEFAULT_COUNT)

  const categoryExists = categories.some((category) => category.id === event?.categoryId)

  return {
    title: event?.title ?? '',
    categoryId:
      event !== undefined && categoryExists ? event.categoryId : (categories[0]?.id ?? ''),
    allDay,
    startDate: momentDate(start),
    startTime: allDay ? ALL_DAY_START : momentTime(start),
    endDate: momentDate(end),
    endTime: allDay ? ALL_DAY_END : momentTime(end),
    location: event?.location ?? '',
    description: event?.description ?? '',
    freq,
    interval,
    byWeekday,
    endKind,
    until,
    count,
  }
}

/** Zet het einde op `start + fallbackDuration` zodra het vóór de start ligt. */
function withValidEnd(state: FormState, fallbackDuration: number): FormState {
  const start = toMoment(state.startDate, state.startTime)
  if (start === null) return state
  const end = toMoment(state.endDate, state.endTime)
  if (end !== null && diffMinutes(end, start) >= 0) return state
  const corrected = shift(start, Math.max(0, fallbackDuration))
  return { ...state, endDate: momentDate(corrected), endTime: momentTime(corrected) }
}

/** Genormaliseerde herhaling: interval >= 1, byWeekday alleen bij 'weekly'. */
function buildRecurrence(state: FormState): Recurrence {
  if (state.freq === 'none') {
    return { freq: 'none', interval: 1, end: { kind: 'never' } }
  }

  const interval = parsePositiveInt(state.interval, MAX_INTERVAL) ?? 1

  let end: RecurrenceEnd = { kind: 'never' }
  if (state.endKind === 'until') {
    end = { kind: 'until', until: state.until }
  } else if (state.endKind === 'count') {
    end = { kind: 'count', count: parsePositiveInt(state.count, MAX_COUNT) ?? 1 }
  }

  if (state.freq === 'weekly') {
    const weekdays = normalizeWeekdays(state.byWeekday)
    return {
      freq: 'weekly',
      interval,
      byWeekday: weekdays,
      end,
    }
  }

  return { freq: state.freq, interval, end }
}

/** Voorbeeld voor de live samenvatting: een half ingevuld veld mag niet storen. */
function previewRecurrence(state: FormState): Recurrence {
  if (state.freq === 'none') return { freq: 'none', interval: 1, end: { kind: 'never' } }
  const base = buildRecurrence(state)
  if (state.endKind === 'count' && parsePositiveInt(state.count, MAX_COUNT) === null) {
    return { ...base, end: { kind: 'never' } }
  }
  return base
}

/** 'dag'/'dagen', 'week'/'weken', ... passend bij het interval. */
function intervalUnitLabel(freq: RecurrenceFreq, interval: number): string {
  const plural = interval > 1
  switch (freq) {
    case 'daily':
      return plural ? 'dagen' : 'dag'
    case 'weekly':
      return plural ? 'weken' : 'week'
    case 'monthly':
      return plural ? 'maanden' : 'maand'
    case 'yearly':
      return 'jaar'
    default:
      return ''
  }
}

/* ========================================================================== */
/* Iconen                                                                     */
/* ========================================================================== */

function LocationIcon(): JSX.Element {
  return (
    <svg
      className="event-dialog__icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 21.5s7-6.1 7-11.1a7 7 0 1 0-14 0c0 5 7 11.1 7 11.1Z" />
      <circle cx="12" cy="10.2" r="2.6" />
    </svg>
  )
}

function RepeatIcon(): JSX.Element {
  return (
    <svg
      className="event-dialog__icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9.5A4.5 4.5 0 0 1 8.5 5H19" />
      <path d="m16 2 3 3-3 3" />
      <path d="M20 14.5A4.5 4.5 0 0 1 15.5 19H5" />
      <path d="m8 22-3-3 3-3" />
    </svg>
  )
}

function TrashIcon(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6.5h16" />
      <path d="M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7" />
      <path d="M6.5 6.5 7.4 19a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12.5" />
      <path d="M10.5 10v6.5M13.5 10v6.5" />
    </svg>
  )
}

/* ========================================================================== */
/* Component                                                                  */
/* ========================================================================== */

/**
 * Het bewerkformulier van de kalender: titel, categorie, hele dag, start/eind,
 * locatie, omschrijving en een volledige herhalingseditor.
 *
 * De dialoog blijft gemonteerd terwijl hij dicht is; de staat wordt daarom in
 * een effect opnieuw opgebouwd zodra hij opengaat of een ander event krijgt.
 */
export function EventDialog({
  open,
  event,
  initialDate,
  categories,
  onSave,
  onDelete,
  onDeleteOccurrence,
  onClose,
  occurrenceDate,
}: EventDialogProps): JSX.Element {
  const baseId = useId()
  const formId = `${baseId}-formulier`
  const titleFieldId = `${baseId}-titel`
  const titleErrorId = `${baseId}-titel-fout`
  const categoryFieldId = `${baseId}-categorie`
  const startDateId = `${baseId}-start-datum`
  const startErrorId = `${baseId}-start-fout`
  const endDateId = `${baseId}-eind-datum`
  const endErrorId = `${baseId}-eind-fout`
  const locationId = `${baseId}-locatie`
  const descriptionId = `${baseId}-omschrijving`
  const freqId = `${baseId}-frequentie`
  const intervalId = `${baseId}-interval`
  const weekdaysLabelId = `${baseId}-weekdagen`
  const untilId = `${baseId}-tot-datum`
  const countId = `${baseId}-aantal-keer`
  const recurrenceEndErrorId = `${baseId}-herhaling-fout`
  const endKindName = `${baseId}-herhaling-einde`

  const [form, setForm] = useState<FormState>(() => createForm(event, initialDate, categories))
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS)
  const [deleteMode, setDeleteMode] = useState<DeleteMode>('none')
  /**
   * De samenvatting verandert bij elke toetsaanslag in het intervalveld
   * ("Elke 1 week", "Elke 12 weken", "Elke 123 weken"). Zonder vertraging zou
   * een schermlezer die reeks allemaal achter elkaar voorlezen; de zichtbare
   * tekst blijft wél direct meelopen.
   */
  const [announcedSummary, setAnnouncedSummary] = useState('')

  const titleRef = useRef<HTMLInputElement | null>(null)
  const startDateRef = useRef<HTMLInputElement | null>(null)
  const endDateRef = useRef<HTMLInputElement | null>(null)
  const endGroupRef = useRef<HTMLDivElement | null>(null)
  const untilRef = useRef<HTMLInputElement | null>(null)
  const countRef = useRef<HTMLInputElement | null>(null)
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null)
  /** Laatst geldige duur in minuten; het einde schuift hiermee mee. */
  const durationRef = useRef<number>(DEFAULT_DURATION_MINUTES)
  /** Tijden van vóór 'hele dag', zodat uitzetten ze terugzet. */
  const timedTimesRef = useRef<{ start: string; end: string } | null>(null)
  /** Handtekening van de laatst geladen invoer; voorkomt overbodige resets. */
  const signatureRef = useRef<string | null>(null)

  /* ---------------------------------------------------------------- Effecten */

  // Staat opnieuw opbouwen bij openen of bij een ander event/andere begindatum.
  useEffect(() => {
    if (!open) {
      signatureRef.current = null
      setDeleteMode('none')
      return
    }

    const signature = `${event?.id ?? ''}|${event?.updatedAt ?? ''}|${initialDate.getTime()}`
    if (signatureRef.current === signature) return
    signatureRef.current = signature

    const next = createForm(event, initialDate, categories)
    setForm(next)
    setErrors(NO_ERRORS)
    setDeleteMode('none')

    const start = toMoment(next.startDate, next.startTime)
    const end = toMoment(next.endDate, next.endTime)
    durationRef.current =
      start !== null && end !== null
        ? Math.max(0, diffMinutes(end, start))
        : DEFAULT_DURATION_MINUTES
    timedTimesRef.current = next.allDay ? null : { start: next.startTime, end: next.endTime }
  }, [open, event, initialDate, categories])

  // De duur onthouden zolang start en einde geldig zijn.
  useEffect(() => {
    const start = toMoment(form.startDate, form.startTime)
    const end = toMoment(form.endDate, form.endTime)
    if (start === null || end === null) return
    const duration = diffMinutes(end, start)
    if (duration >= 0) durationRef.current = duration
  }, [form.startDate, form.startTime, form.endDate, form.endTime])

  // De omschrijving groeit mee met de inhoud, tot een maximum.
  useLayoutEffect(() => {
    const element = descriptionRef.current
    if (element === null) return
    element.style.height = 'auto'
    element.style.height = `${Math.max(
      DESCRIPTION_MIN_HEIGHT,
      Math.min(element.scrollHeight, DESCRIPTION_MAX_HEIGHT),
    )}px`
  }, [form.description, open])

  /* ----------------------------------------------------------- Afgeleide waarden */

  const editing = event !== undefined
  const recurring = event !== undefined && isRecurring(event.recurrence)
  const occurrenceLabelDate = occurrenceDate === undefined ? null : parseLocal(occurrenceDate)
  const hasOccurrence =
    occurrenceDate !== undefined &&
    occurrenceLabelDate !== null &&
    !Number.isNaN(occurrenceLabelDate.getTime())

  const startMoment = toMoment(form.startDate, form.startTime)
  const endMoment = toMoment(form.endDate, form.endTime)
  const endBeforeStart =
    startMoment !== null && endMoment !== null && diffMinutes(endMoment, startMoment) < 0
  const endError = endBeforeStart ? END_BEFORE_START : errors.end

  const selectedCategory = categories.find((category) => category.id === form.categoryId)
  const dotStyle: CSSProperties = {
    backgroundColor: selectedCategory?.color ?? 'var(--border-strong)',
  }

  const intervalValue = parsePositiveInt(form.interval, MAX_INTERVAL) ?? 1
  const summary = describeRecurrence(previewRecurrence(form))
  const eventTitle = event?.title.trim() === '' || event === undefined ? UNTITLED : event.title

  useEffect(() => {
    if (!open) {
      setAnnouncedSummary('')
      return undefined
    }
    const timer = window.setTimeout(() => setAnnouncedSummary(summary), SUMMARY_ANNOUNCE_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [open, summary])

  /* ------------------------------------------------------------------ Helpers */

  function clearError(key: keyof FormErrors): void {
    setErrors((previous) => {
      if (previous[key] === null) return previous
      const next: FormErrors = { ...previous }
      next[key] = null
      return next
    })
  }

  /** Verzet de start en laat het einde met behoud van de duur meeschuiven. */
  function applyStart(patch: Partial<FormState>): void {
    const next: FormState = { ...form, ...patch }
    const start = toMoment(next.startDate, next.startTime)
    if (start === null) {
      setForm(next)
      return
    }
    const moved = shift(start, Math.max(0, durationRef.current))
    setForm({ ...next, endDate: momentDate(moved), endTime: momentTime(moved) })
    clearError('end')
  }

  /* ----------------------------------------------------------------- Handlers */

  function handleTitleChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    const value = changeEvent.target.value
    setForm({ ...form, title: value })
    if (value.trim() !== '') clearError('title')
  }

  function handleCategoryChange(changeEvent: ChangeEvent<HTMLSelectElement>): void {
    setForm({ ...form, categoryId: changeEvent.target.value })
  }

  function handleAllDayToggle(): void {
    if (form.allDay) {
      const remembered = timedTimesRef.current
      const next: FormState = {
        ...form,
        allDay: false,
        startTime: remembered?.start ?? DEFAULT_START_TIME,
        endTime: remembered?.end ?? DEFAULT_END_TIME,
      }
      setForm(withValidEnd(next, DEFAULT_DURATION_MINUTES))
      clearError('end')
      return
    }

    timedTimesRef.current = { start: form.startTime, end: form.endTime }
    const next: FormState = {
      ...form,
      allDay: true,
      startTime: ALL_DAY_START,
      endTime: ALL_DAY_END,
    }
    setForm(withValidEnd(next, LAST_MINUTE_OF_DAY))
    clearError('end')
  }

  function handleStartDateChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    applyStart({ startDate: changeEvent.target.value })
    clearError('start')
  }

  function handleStartTimeChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    applyStart({ startTime: changeEvent.target.value })
    clearError('start')
  }

  function handleEndDateChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    setForm({ ...form, endDate: changeEvent.target.value })
    clearError('end')
  }

  function handleEndTimeChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    setForm({ ...form, endTime: changeEvent.target.value })
    clearError('end')
  }

  /** Bij het verlaten van de eindvelden een te vroeg einde stil herstellen. */
  function handleEndBlur(focusEvent: ReactFocusEvent<HTMLInputElement>): void {
    const group = endGroupRef.current
    const nextFocused = focusEvent.relatedTarget
    if (group !== null && nextFocused !== null && group.contains(nextFocused)) return

    const fallback = form.allDay
      ? Math.max(durationRef.current, LAST_MINUTE_OF_DAY)
      : durationRef.current
    const corrected = withValidEnd(form, fallback)
    if (corrected === form) return
    setForm(corrected)
    clearError('end')
  }

  function handleLocationChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    setForm({ ...form, location: changeEvent.target.value })
  }

  function handleDescriptionChange(changeEvent: ChangeEvent<HTMLTextAreaElement>): void {
    setForm({ ...form, description: changeEvent.target.value })
  }

  function handleFreqChange(changeEvent: ChangeEvent<HTMLSelectElement>): void {
    const value = changeEvent.target.value
    if (!isFreq(value)) return
    const next: FormState = { ...form, freq: value }
    if (value === 'weekly' && next.byWeekday.length === 0) {
      const startDay = parseLocal(form.startDate)
      next.byWeekday = [Number.isNaN(startDay.getTime()) ? new Date().getDay() : startDay.getDay()]
    }
    setForm(next)
    clearError('recurrenceEnd')
  }

  function handleIntervalChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    setForm({ ...form, interval: changeEvent.target.value })
  }

  function handleIntervalBlur(): void {
    const normalized = String(parsePositiveInt(form.interval, MAX_INTERVAL) ?? 1)
    if (normalized === form.interval) return
    setForm({ ...form, interval: normalized })
  }

  function toggleWeekday(weekday: number): void {
    const active = form.byWeekday.includes(weekday)
    // Er moet altijd minstens één dag gekozen blijven.
    if (active && form.byWeekday.length === 1) return
    const next = active
      ? form.byWeekday.filter((day) => day !== weekday)
      : [...form.byWeekday, weekday].sort((a, b) => a - b)
    setForm({ ...form, byWeekday: next })
  }

  function handleEndKindChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    const value = changeEvent.target.value
    if (!isEndKind(value)) return
    setForm({ ...form, endKind: value })
    clearError('recurrenceEnd')
  }

  function handleUntilChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    setForm({ ...form, until: changeEvent.target.value })
    clearError('recurrenceEnd')
  }

  function handleCountChange(changeEvent: ChangeEvent<HTMLInputElement>): void {
    setForm({ ...form, count: changeEvent.target.value })
    clearError('recurrenceEnd')
  }

  function handleCountBlur(): void {
    const normalized = String(parsePositiveInt(form.count, MAX_COUNT) ?? DEFAULT_COUNT)
    if (normalized === form.count) return
    setForm({ ...form, count: normalized })
  }

  /* -------------------------------------------------------------- Opslaan */

  function save(): void {
    const title = form.title.trim()
    const start = toMoment(form.startDate, form.startTime)
    const end = toMoment(form.endDate, form.endTime)

    const nextErrors: FormErrors = {
      title: title === '' ? TITLE_REQUIRED : null,
      start: start === null ? START_INVALID : null,
      end: null,
      recurrenceEnd: null,
    }

    if (end === null) {
      nextErrors.end = END_INVALID
    } else if (start !== null && diffMinutes(end, start) < 0) {
      nextErrors.end = END_BEFORE_START
    }

    if (form.freq !== 'none') {
      if (form.endKind === 'until') {
        const until = parseLocal(form.until)
        if (Number.isNaN(until.getTime())) {
          nextErrors.recurrenceEnd = UNTIL_INVALID
        } else if (start !== null && dayNumber(until) < dayNumber(start.day)) {
          nextErrors.recurrenceEnd = UNTIL_BEFORE_START
        }
      } else if (form.endKind === 'count' && parsePositiveInt(form.count, MAX_COUNT) === null) {
        nextErrors.recurrenceEnd = COUNT_INVALID
      }
    }

    setErrors(nextErrors)

    if (nextErrors.title !== null) {
      titleRef.current?.focus()
      return
    }
    if (nextErrors.start !== null) {
      startDateRef.current?.focus()
      return
    }
    if (nextErrors.end !== null) {
      endDateRef.current?.focus()
      return
    }
    if (nextErrors.recurrenceEnd !== null) {
      if (form.endKind === 'until') untilRef.current?.focus()
      else countRef.current?.focus()
      return
    }
    if (start === null || end === null) return

    const draft: EventDraft = {
      id: event?.id,
      title,
      description: form.description.trim(),
      location: form.location.trim(),
      allDay: form.allDay,
      start: `${momentDate(start)}T${form.allDay ? ALL_DAY_START : momentTime(start)}`,
      end: `${momentDate(end)}T${form.allDay ? ALL_DAY_END : momentTime(end)}`,
      categoryId: form.categoryId === '' ? (categories[0]?.id ?? '') : form.categoryId,
      recurrence: buildRecurrence(form),
      exceptions: [...(event?.exceptions ?? [])],
    }

    onSave(draft)
    onClose()
  }

  function handleSubmit(submitEvent: FormEvent<HTMLFormElement>): void {
    submitEvent.preventDefault()
    save()
  }

  /**
   * Ctrl/Cmd+Enter slaat op vanuit elk veld, ook vanuit de omschrijving.
   * Enter in een gewoon invoerveld doet hetzelfde: de opslaanknop staat in de
   * voettekst van de Modal en hoort via `form=` bij dit formulier, maar niet
   * elke omgeving leidt impliciete verzending daar doorheen. Door hier zelf af
   * te handelen (met preventDefault) gebeurt het precies één keer.
   */
  function handleKeyDown(keyEvent: ReactKeyboardEvent<HTMLFormElement>): void {
    if (keyEvent.key !== 'Enter') return

    if (keyEvent.ctrlKey || keyEvent.metaKey) {
      keyEvent.preventDefault()
      save()
      return
    }

    const target = keyEvent.target
    if (!(target instanceof HTMLInputElement)) return
    if (
      target.type === 'radio' ||
      target.type === 'checkbox' ||
      target.type === 'button' ||
      target.type === 'submit'
    ) {
      return
    }
    keyEvent.preventDefault()
    save()
  }

  /* ------------------------------------------------------------ Verwijderen */

  function handleDeleteClick(): void {
    if (event === undefined) return
    setDeleteMode(recurring && hasOccurrence ? 'choice' : 'confirm')
  }

  function closeDeleteDialog(): void {
    setDeleteMode('none')
  }

  function handleDeleteSeries(): void {
    if (event === undefined) return
    setDeleteMode('none')
    onDelete(event)
    onClose()
  }

  function handleDeleteOccurrence(): void {
    if (event === undefined || occurrenceDate === undefined) return
    setDeleteMode('none')
    onDeleteOccurrence(event, occurrenceDate)
    onClose()
  }

  /* --------------------------------------------------------------- Rendering */

  const footer = (
    <div className="event-dialog__footer">
      {editing ? (
        <button
          type="button"
          className="btn btn-ghost event-dialog__delete"
          onClick={handleDeleteClick}
        >
          <TrashIcon />
          Verwijderen
        </button>
      ) : null}
      <div className="event-dialog__actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Annuleren
        </button>
        <button type="submit" form={formId} className="btn btn-primary">
          Opslaan
        </button>
      </div>
    </div>
  )

  return (
    <>
      <Modal
        open={open}
        title={editing ? 'Evenement bewerken' : 'Nieuw evenement'}
        onClose={onClose}
        size="md"
        footer={footer}
      >
        <form
          id={formId}
          className="event-dialog"
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
          noValidate
        >
          {recurring ? (
            <p className="event-dialog__notice">
              <RepeatIcon />
              <span>
                Deze afspraak hoort bij een reeks. Wijzigingen gelden voor alle verschijningen.
              </span>
            </p>
          ) : null}

          {/* 1. Titel ------------------------------------------------------- */}
          <div className="field">
            <label className="field-label" htmlFor={titleFieldId}>
              Titel
            </label>
            <input
              id={titleFieldId}
              ref={titleRef}
              className="input"
              type="text"
              value={form.title}
              onChange={handleTitleChange}
              placeholder="Waar gaat het over?"
              maxLength={200}
              autoComplete="off"
              data-autofocus=""
              aria-invalid={errors.title !== null}
              aria-describedby={errors.title !== null ? titleErrorId : undefined}
            />
            {errors.title !== null ? (
              <p className="field-error" id={titleErrorId}>
                {errors.title}
              </p>
            ) : null}
          </div>

          {/* 2. Categorie --------------------------------------------------- */}
          <div className="field">
            <label className="field-label" htmlFor={categoryFieldId}>
              Categorie
            </label>
            <div className="event-dialog__category">
              <span className="event-dialog__dot" style={dotStyle} aria-hidden="true" />
              <select
                id={categoryFieldId}
                className="select event-dialog__category-select"
                value={form.categoryId}
                onChange={handleCategoryChange}
                disabled={categories.length === 0}
              >
                {categories.length === 0 ? <option value="">Geen categorieën</option> : null}
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3. Hele dag ---------------------------------------------------- */}
          <div className="event-dialog__allday">
            <button
              type="button"
              role="switch"
              aria-checked={form.allDay}
              className="event-dialog__switch"
              onClick={handleAllDayToggle}
            >
              <span className="event-dialog__switch-track" aria-hidden="true">
                <span className="event-dialog__switch-thumb" />
              </span>
              <span className="event-dialog__switch-text">Hele dag</span>
            </button>
          </div>

          {/* 4 + 5. Start en einde ------------------------------------------ */}
          <div className="event-dialog__grid">
            <div className="field">
              <label className="field-label" htmlFor={startDateId}>
                Start
              </label>
              <div className="event-dialog__datetime">
                <input
                  id={startDateId}
                  ref={startDateRef}
                  className="input event-dialog__date"
                  type="date"
                  value={form.startDate}
                  onChange={handleStartDateChange}
                  aria-invalid={errors.start !== null}
                  aria-describedby={errors.start !== null ? startErrorId : undefined}
                />
                {form.allDay ? null : (
                  <input
                    className="input event-dialog__time"
                    type="time"
                    value={form.startTime}
                    onChange={handleStartTimeChange}
                    aria-label="Starttijd"
                    aria-invalid={errors.start !== null}
                    aria-describedby={errors.start !== null ? startErrorId : undefined}
                  />
                )}
              </div>
              {errors.start !== null ? (
                <p className="field-error" id={startErrorId}>
                  {errors.start}
                </p>
              ) : null}
            </div>

            <div className="field" ref={endGroupRef}>
              <label className="field-label" htmlFor={endDateId}>
                Einde
              </label>
              <div className="event-dialog__datetime">
                <input
                  id={endDateId}
                  ref={endDateRef}
                  className="input event-dialog__date"
                  type="date"
                  value={form.endDate}
                  onChange={handleEndDateChange}
                  onBlur={handleEndBlur}
                  aria-invalid={endError !== null}
                  aria-describedby={endError !== null ? endErrorId : undefined}
                />
                {form.allDay ? null : (
                  <input
                    className="input event-dialog__time"
                    type="time"
                    value={form.endTime}
                    onChange={handleEndTimeChange}
                    onBlur={handleEndBlur}
                    aria-label="Eindtijd"
                    aria-invalid={endError !== null}
                    aria-describedby={endError !== null ? endErrorId : undefined}
                  />
                )}
              </div>
              {endError !== null ? (
                <p className="field-error" id={endErrorId}>
                  {endError}
                </p>
              ) : null}
            </div>
          </div>

          {/* 6. Locatie ----------------------------------------------------- */}
          <div className="field">
            <label className="field-label" htmlFor={locationId}>
              Locatie
            </label>
            <div className="event-dialog__with-icon">
              <LocationIcon />
              <input
                id={locationId}
                className="input event-dialog__icon-input"
                type="text"
                value={form.location}
                onChange={handleLocationChange}
                placeholder="Waar vindt het plaats?"
                maxLength={200}
                autoComplete="off"
              />
            </div>
          </div>

          {/* 7. Omschrijving ------------------------------------------------ */}
          <div className="field">
            <label className="field-label" htmlFor={descriptionId}>
              Omschrijving
            </label>
            <textarea
              id={descriptionId}
              ref={descriptionRef}
              className="input event-dialog__textarea"
              value={form.description}
              onChange={handleDescriptionChange}
              placeholder="Notities, agenda of een link"
              rows={3}
            />
          </div>

          {/* 8. Herhaling --------------------------------------------------- */}
          <fieldset className="event-dialog__recurrence">
            <legend className="event-dialog__legend">Herhaling</legend>

            <div className="field">
              <label className="field-label" htmlFor={freqId}>
                Frequentie
              </label>
              <select
                id={freqId}
                className="select"
                value={form.freq}
                onChange={handleFreqChange}
              >
                <option value="none">Eenmalig</option>
                <option value="daily">Dagelijks</option>
                <option value="weekly">Wekelijks</option>
                <option value="monthly">Maandelijks</option>
                <option value="yearly">Jaarlijks</option>
              </select>
            </div>

            {form.freq === 'none' ? null : (
              <>
                <div className="event-dialog__interval">
                  <label className="field-label" htmlFor={intervalId}>
                    Herhaal elke
                  </label>
                  <input
                    id={intervalId}
                    className="input event-dialog__number"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_INTERVAL}
                    step={1}
                    value={form.interval}
                    onChange={handleIntervalChange}
                    onBlur={handleIntervalBlur}
                  />
                  <span className="event-dialog__interval-unit">
                    {intervalUnitLabel(form.freq, intervalValue)}
                  </span>
                </div>

                {form.freq === 'weekly' ? (
                  <div className="field">
                    <span className="field-label" id={weekdaysLabelId}>
                      Op deze dagen
                    </span>
                    <div
                      className="event-dialog__weekdays"
                      role="group"
                      aria-labelledby={weekdaysLabelId}
                    >
                      {WEEKDAY_LABELS_SHORT.map((label, index) => {
                        // WEEKDAY_LABELS_* zijn maandag-eerst; byWeekday is zondag-geïndexeerd.
                        const weekday = (index + 1) % 7
                        const active = form.byWeekday.includes(weekday)
                        return (
                          <button
                            key={weekday}
                            type="button"
                            className="chip event-dialog__weekday"
                            aria-pressed={active}
                            aria-label={WEEKDAY_LABELS_LONG[index] ?? label}
                            onClick={() => {
                              toggleWeekday(weekday)
                            }}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                    <p className="field-hint">Er blijft altijd minstens één dag gekozen.</p>
                  </div>
                ) : null}

                <fieldset className="event-dialog__end">
                  <legend className="field-label">Einde van de reeks</legend>

                  <div className="event-dialog__radio-row">
                    <label className="event-dialog__radio">
                      <input
                        type="radio"
                        name={endKindName}
                        value="never"
                        checked={form.endKind === 'never'}
                        onChange={handleEndKindChange}
                      />
                      <span>Nooit</span>
                    </label>
                  </div>

                  <div className="event-dialog__radio-row">
                    <label className="event-dialog__radio">
                      <input
                        type="radio"
                        name={endKindName}
                        value="until"
                        checked={form.endKind === 'until'}
                        onChange={handleEndKindChange}
                      />
                      <span>Op datum</span>
                    </label>
                    <input
                      id={untilId}
                      ref={untilRef}
                      className="input event-dialog__inline-input"
                      type="date"
                      value={form.until}
                      onChange={handleUntilChange}
                      disabled={form.endKind !== 'until'}
                      aria-label="Einddatum van de herhaling"
                      aria-invalid={form.endKind === 'until' && errors.recurrenceEnd !== null}
                      aria-describedby={
                        form.endKind === 'until' && errors.recurrenceEnd !== null
                          ? recurrenceEndErrorId
                          : undefined
                      }
                    />
                  </div>

                  <div className="event-dialog__radio-row">
                    <label className="event-dialog__radio">
                      <input
                        type="radio"
                        name={endKindName}
                        value="count"
                        checked={form.endKind === 'count'}
                        onChange={handleEndKindChange}
                      />
                      <span>Na</span>
                    </label>
                    <input
                      id={countId}
                      ref={countRef}
                      className="input event-dialog__number"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_COUNT}
                      step={1}
                      value={form.count}
                      onChange={handleCountChange}
                      onBlur={handleCountBlur}
                      disabled={form.endKind !== 'count'}
                      aria-label="Aantal keer"
                      aria-invalid={form.endKind === 'count' && errors.recurrenceEnd !== null}
                      aria-describedby={
                        form.endKind === 'count' && errors.recurrenceEnd !== null
                          ? recurrenceEndErrorId
                          : undefined
                      }
                    />
                    <span className="event-dialog__radio-suffix">keer</span>
                  </div>

                  {errors.recurrenceEnd !== null ? (
                    <p className="field-error" id={recurrenceEndErrorId}>
                      {errors.recurrenceEnd}
                    </p>
                  ) : null}
                </fieldset>
              </>
            )}

            <p className="event-dialog__summary">
              <RepeatIcon />
              <span aria-hidden="true">{summary}</span>
              <span className="sr-only" aria-live="polite" aria-atomic="true">
                {announcedSummary}
              </span>
            </p>
          </fieldset>
        </form>
      </Modal>

      {/* Niet-herhalend: één bevestiging. ------------------------------------ */}
      <ConfirmDialog
        open={deleteMode === 'confirm'}
        title="Evenement verwijderen"
        message={
          recurring
            ? `"${eventTitle}" is een herhalende afspraak. De hele reeks wordt verwijderd.`
            : `Weet je zeker dat je "${eventTitle}" wilt verwijderen?`
        }
        confirmLabel="Verwijderen"
        cancelLabel="Annuleren"
        destructive
        onConfirm={handleDeleteSeries}
        onCancel={closeDeleteDialog}
      />

      {/* Herhalend: deze verschijning, de hele reeks, of niets. -------------- */}
      <Modal
        open={deleteMode === 'choice'}
        title="Verwijderen uit reeks"
        onClose={closeDeleteDialog}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeDeleteDialog}
              data-autofocus=""
            >
              Annuleren
            </button>
            <button type="button" className="btn" onClick={handleDeleteOccurrence}>
              Alleen deze afspraak
            </button>
            <button type="button" className="btn btn-danger" onClick={handleDeleteSeries}>
              Hele reeks
            </button>
          </>
        }
      >
        <p className="event-dialog__confirm">
          {`"${eventTitle}" hoort bij een reeks. Wil je alleen de afspraak van `}
          <strong>
            {occurrenceLabelDate !== null && !Number.isNaN(occurrenceLabelDate.getTime())
              ? formatDayLong(occurrenceLabelDate)
              : 'deze dag'}
          </strong>
          {' verwijderen, of de hele reeks?'}
        </p>
      </Modal>
    </>
  )
}
