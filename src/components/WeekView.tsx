/**
 * WeekView — weekweergave met een doorlopend tijdraster van 00:00 tot 24:00.
 *
 * Opbouw (één scrollcontainer voor beide richtingen, zodat de dagkoprij,
 * de hele-dag-strook en de tijdgoot binnen dezelfde scroll sticky kunnen zijn):
 *
 *   ┌───────────┬─────────────────────────────────────────────┐
 *   │ hoek      │ dagkoprij (sticky boven)                    │
 *   ├───────────┼─────────────────────────────────────────────┤
 *   │ Hele dag  │ strook met hele-dag-events (max. 3 rijen)    │
 *   ├───────────┼─────────────────────────────────────────────┤
 *   │ tijdgoot  │ 7 dagkolommen met uurlijnen, blokken, nu-lijn│
 *   └───────────┴─────────────────────────────────────────────┘
 *
 * Het buitenste raster heeft twee kolommen (goot + dagen); de drie rijen
 * gebruiken elk een binnenraster van zeven gelijke kolommen, zodat kop, strook
 * en tijdraster gegarandeerd uitgelijnd blijven — ook wanneer er horizontaal
 * gescrold wordt.
 *
 * De uurhoogte staat in de CSS-variabele `--hour-height` (standaard 48px). Die
 * wordt hier één keer uitgelezen, zodat de absolute posities van blokken,
 * uurlabels en de nu-lijn in pixels exact overeenkomen met wat de CSS tekent.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import type { Category, CategoryId, LocalDate, Occurrence } from '../types'
import {
  WEEKDAY_LABELS_SHORT,
  addDays,
  addMinutes,
  formatDayLong,
  formatDayShort,
  formatRangeHeading,
  isSameDay,
  isToday,
  isWeekend,
  startOfDay,
  toLocalDate,
  weekDays,
} from '../lib/date'
import type { DayColumnLayout } from '../lib/occurrences'
import { groupByDate, layoutDayColumns } from '../lib/occurrences'
import { EventChip } from './EventChip'
import './WeekView.css'

export interface WeekViewProps {
  anchor: Date
  occurrences: Occurrence[]
  categories: Category[]
  selectedDate: Date
  onSelectDate(date: Date): void
  onOpenOccurrence(occurrence: Occurrence): void
  onCreateAt(date: Date): void
}

/** Valt terug op deze hoogte als `--hour-height` niet leesbaar is. */
const DEFAULT_HOUR_HEIGHT = 48

/** Minimale hoogte van een blok, zodat een afspraak van 5 minuten klikbaar blijft. */
const MIN_BLOCK_HEIGHT = 22

/** Ruimte (px) links en rechts van een blok binnen zijn kolom. */
const BLOCK_INSET = 2

/** Klikken op een leeg tijdvak rondt af op een kwartier. */
const SNAP_MINUTES = 15

/** Bij het openen scrolt het raster hierheen als vandaag niet in beeld is. */
const DEFAULT_SCROLL_HOUR = 7

/** Starttijd bij het aanmaken met het toetsenbord (geen klikpositie beschikbaar). */
const KEYBOARD_CREATE_HOUR = 9

const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR

/**
 * Hoeveel blokken er naast elkaar passen voordat ze onleesbaar smal worden.
 * Een dagkolom is minimaal `--week-col-min` (90px) breed; bij meer dan vier
 * kolommen blijft er per blok minder dan 20px over. Alles daarboven wordt
 * getrapt over de laatste kolom gelegd in plaats van verder te versmallen.
 */
const MAX_COLUMNS = 4

/** Horizontale verspringing (px) per weggevouwen kolom. */
const STACK_OFFSET = 6

/** De nu-lijn schuift elke minuut op. */
const NOW_TICK_MS = 60_000

/** Uurlabels in de goot: 01:00 t/m 23:00 (00:00 valt samen met de bovenrand). */
const HOUR_LABELS: readonly number[] = Array.from({ length: 23 }, (_, index) => index + 1)

/** De verschijningen van één dag, opgesplitst naar strook en tijdraster. */
interface DayContent {
  day: Date
  date: LocalDate
  allDay: Occurrence[]
  layout: DayColumnLayout[]
  weekend: boolean
}

/** Eén dagkolom, inclusief de staat die per render wordt afgeleid. */
interface DayCell extends DayContent {
  today: boolean
  selected: boolean
}

/**
 * Weekweergave: zeven dagkolommen met een tijdraster, een strook voor
 * hele-dag-events en een nu-lijn op de kolom van vandaag.
 */
export function WeekView({
  anchor,
  occurrences,
  categories,
  selectedDate,
  onSelectDate,
  onOpenOccurrence,
  onCreateAt,
}: WeekViewProps): JSX.Element {
  const rootRef = useRef<HTMLElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const didInitialScroll = useRef(false)

  const [hourHeight, setHourHeight] = useState<number>(DEFAULT_HOUR_HEIGHT)
  const [now, setNow] = useState<Date>(() => new Date())

  const days = useMemo(() => weekDays(anchor), [anchor])
  const grouped = useMemo(() => groupByDate(occurrences), [occurrences])

  const categoryById = useMemo(() => {
    const map = new Map<CategoryId, Category>()
    for (const category of categories) map.set(category.id, category)
    return map
  }, [categories])

  const content = useMemo<DayContent[]>(
    () =>
      days.map((day) => {
        const date = toLocalDate(day)
        const allDay: Occurrence[] = []
        const timed: Occurrence[] = []

        for (const occurrence of grouped.get(date) ?? []) {
          if (occurrence.allDay) allDay.push(occurrence)
          else timed.push(occurrence)
        }

        return { day, date, allDay, layout: layoutDayColumns(timed), weekend: isWeekend(day) }
      }),
    [days, grouped],
  )

  // Bewust niet gememoiseerd: `isToday` moet ook na middernacht kloppen, en de
  // nu-timer zorgt voor een render per minuut. Zeven vergelijkingen per render.
  const cells: DayCell[] = content.map((cell) => ({
    ...cell,
    today: isToday(cell.day),
    selected: isSameDay(cell.day, selectedDate),
  }))

  const showsToday = cells.some((cell) => cell.today)

  /**
   * Leest de werkelijke uurhoogte uit de CSS en scrolt het raster eenmalig naar
   * de openingspositie. Beide gebeuren in dezelfde effect-doorloop, zodat er met
   * dezelfde gemeten waarde wordt gerekend.
   */
  useEffect(() => {
    const measured = readHourHeight(rootRef.current)
    setHourHeight((previous) => (previous === measured ? previous : measured))

    const scroller = scrollRef.current
    if (scroller !== null && !didInitialScroll.current) {
      didInitialScroll.current = true
      scroller.scrollTop = initialScrollTop(measured, showsToday)
    }

    const handleResize = (): void => {
      const next = readHourHeight(rootRef.current)
      setHourHeight((previous) => (previous === next ? previous : next))
    }

    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [showsToday])

  /**
   * De nu-lijn loopt door, ook wanneer vandaag (nog) niet in beeld is: zo klopt
   * de weergave ook wanneer de week over middernacht heen blijft openstaan.
   */
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), NOW_TICK_MS)
    return () => {
      window.clearInterval(timer)
    }
  }, [])

  const handleCreateAt = useCallback(
    (day: Date, mouseEvent: ReactMouseEvent<HTMLButtonElement>): void => {
      onCreateAt(addMinutes(startOfDay(day), minutesFromPointer(mouseEvent, hourHeight)))
    },
    [onCreateAt, hourHeight],
  )

  const nowTop = ((now.getHours() * MINUTES_PER_HOUR + now.getMinutes()) / MINUTES_PER_HOUR) * hourHeight
  const gridHeight = hourHeight * 24
  const spansMonths = weekSpansMonths(days)

  return (
    <section
      className="week-view"
      aria-label={`Weekweergave — ${formatRangeHeading('week', anchor)}`}
      ref={rootRef}
    >
      <div className="week-view__scroll" ref={scrollRef}>
        <div className="week-view__grid">
          <div className="week-view__corner" aria-hidden="true" />

          <div className="week-view__head">
            {cells.map((cell) => (
              <button
                key={cell.date}
                type="button"
                className={dayHeadClassName(cell)}
                aria-label={dayHeadLabel(cell)}
                aria-pressed={cell.selected}
                aria-current={cell.today ? 'date' : undefined}
                onClick={() => onSelectDate(cell.day)}
              >
                <span className="week-view__day-name" aria-hidden="true">
                  {WEEKDAY_LABELS_SHORT[(cell.day.getDay() + 6) % 7] ?? ''}
                </span>
                <span className="week-view__day-date" aria-hidden="true">
                  {spansMonths ? formatDayShort(cell.day) : cell.day.getDate()}
                </span>
              </button>
            ))}
          </div>

          <div className="week-view__allday-label">Hele dag</div>

          <div className="week-view__allday">
            {cells.map((cell) => (
              <div
                key={cell.date}
                className={`week-view__allday-cell${cell.weekend ? ' week-view__allday-cell--weekend' : ''}`}
              >
                {cell.allDay.map((occurrence) => (
                  <EventChip
                    key={`${cell.date}-${occurrence.key}`}
                    occurrence={occurrence}
                    category={categoryById.get(occurrence.event.categoryId)}
                    variant="compact"
                    onSelect={onOpenOccurrence}
                  />
                ))}
              </div>
            ))}
          </div>

          <div className="week-view__gutter" aria-hidden="true">
            {HOUR_LABELS.map((hour) => (
              <span
                key={hour}
                className="week-view__hour"
                style={{ top: `${hour * hourHeight}px` }}
              >
                {`${String(hour).padStart(2, '0')}:00`}
              </span>
            ))}
          </div>

          <div className="week-view__body">
            {cells.map((cell) => (
              <div key={cell.date} className={dayColumnClassName(cell)}>
                <button
                  type="button"
                  className="week-view__day-canvas"
                  aria-label={`Nieuw evenement op ${formatDayLong(cell.day)}`}
                  onClick={(mouseEvent) => handleCreateAt(cell.day, mouseEvent)}
                />

                {cell.layout.map(({ occurrence, column, columns }) => (
                  <EventChip
                    key={`${cell.date}-${occurrence.key}`}
                    occurrence={occurrence}
                    category={categoryById.get(occurrence.event.categoryId)}
                    variant="block"
                    onSelect={onOpenOccurrence}
                    style={blockStyle(occurrence, cell.day, hourHeight, gridHeight, column, columns)}
                  />
                ))}

                {cell.today ? (
                  <div className="week-view__now" style={{ top: `${nowTop}px` }} aria-hidden="true">
                    <span className="week-view__now-dot" />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lege staat waar de gebruiker kijkt; de teller in de kopbalk staat
          klein en rechtsboven. */}
      {occurrences.length === 0 ? (
        <p className="week-view__empty" role="status">
          Geen evenementen gevonden in deze week.
        </p>
      ) : null}
    </section>
  )
}

/* ------------------------------------------------------------------ *
 * Interne hulpfuncties
 * ------------------------------------------------------------------ */

/** Loopt de getoonde week over een maandgrens? Dan toont de kop ook de maand. */
function weekSpansMonths(days: Date[]): boolean {
  const first = days[0]
  const last = days[days.length - 1]
  if (first === undefined || last === undefined) return false
  return first.getMonth() !== last.getMonth()
}

function dayHeadClassName(cell: DayCell): string {
  return [
    'week-view__day-head',
    cell.today ? 'week-view__day-head--today' : '',
    cell.weekend ? 'week-view__day-head--weekend' : '',
  ]
    .filter((part) => part !== '')
    .join(' ')
}

function dayColumnClassName(cell: DayCell): string {
  return [
    'week-view__day',
    cell.today ? 'week-view__day--today' : '',
    cell.weekend ? 'week-view__day--weekend' : '',
  ]
    .filter((part) => part !== '')
    .join(' ')
}

/** Bv. `maandag 21 september 2026, vandaag`. */
function dayHeadLabel(cell: DayCell): string {
  const parts = [formatDayLong(cell.day)]
  if (cell.today) parts.push('vandaag')

  const count = cell.allDay.length + cell.layout.length
  if (count === 0) parts.push('geen evenementen')
  else parts.push(count === 1 ? '1 evenement' : `${count} evenementen`)

  return parts.join(', ')
}

/**
 * Positie en hoogte van één blok binnen zijn dagkolom. Een meerdaags event
 * wordt op de dag geklemd; de hoogte heeft een ondergrens zodat een heel korte
 * afspraak aanklikbaar blijft, en het blok steekt nooit onder het raster uit.
 */
function blockStyle(
  occurrence: Occurrence,
  day: Date,
  hourHeight: number,
  gridHeight: number,
  column: number,
  columns: number,
): CSSProperties {
  const dayStart = startOfDay(day)
  // Het einde van de dag komt uit de kalender, niet uit een vaste 24-uurs
  // constante: op de dag van de herfstovergang duurt de dag 25 uur en zou
  // `dayStart + 24u` op 23:00 lokale tijd uitkomen, waardoor een afspraak van
  // 23:00 volledig platgedrukt werd.
  const dayEnd = startOfDay(addDays(day, 1))

  const startMinutes = minutesIntoDay(occurrence.start, dayStart, dayEnd)
  const endMinutes = Math.max(minutesIntoDay(occurrence.end, dayStart, dayEnd), startMinutes)

  const height = Math.max(((endMinutes - startMinutes) / MINUTES_PER_HOUR) * hourHeight, MIN_BLOCK_HEIGHT)
  const top = clamp(
    (startMinutes / MINUTES_PER_HOUR) * hourHeight,
    0,
    Math.max(gridHeight - height, 0),
  )

  // Meer dan MAX_COLUMNS overlappende afspraken zouden elk blok tot een
  // onzichtbare sliver knijpen (en het toch klikbaar houden). De extra blokken
  // delen daarom de laatste kolom en verspringen per stuk een paar pixels.
  const rawColumns = columns > 0 ? columns : 1
  const safeColumns = Math.min(rawColumns, MAX_COLUMNS)
  const rawColumn = clamp(column, 0, rawColumns - 1)
  const safeColumn = Math.min(rawColumn, safeColumns - 1)
  const stacked = rawColumn - safeColumn

  const left = percentage((safeColumn / safeColumns) * 100)
  const width = percentage((1 / safeColumns) * 100)
  const inset = BLOCK_INSET + stacked * STACK_OFFSET

  return {
    position: 'absolute',
    top: `${round(top)}px`,
    height: `${round(height)}px`,
    left: `calc(${left}% + ${inset}px)`,
    width: `calc(${width}% - ${inset + BLOCK_INSET}px)`,
    zIndex: 1 + rawColumn,
  }
}

/**
 * Minuten sinds middernacht binnen deze kalenderdag, geklemd op `[0, 1440]`.
 * Er wordt met de wandklok gerekend (`getHours`/`getMinutes`) in plaats van met
 * milliseconden, zodat de blokken op een 23- of 25-uursdag precies onder de
 * uurlabels in de goot blijven staan.
 */
function minutesIntoDay(moment: Date, dayStart: Date, dayEnd: Date): number {
  const time = moment.getTime()
  if (!Number.isFinite(time) || time <= dayStart.getTime()) return 0
  if (time >= dayEnd.getTime()) return MINUTES_PER_DAY
  return moment.getHours() * MINUTES_PER_HOUR + moment.getMinutes() + moment.getSeconds() / 60
}

/**
 * Minuten sinds middernacht op basis van de klikpositie binnen de kolom,
 * afgerond op het dichtstbijzijnde kwartier. Bij toetsenbordbediening
 * (`detail === 0`, dus geen muispositie) wordt een vast ochtenduur gebruikt.
 */
function minutesFromPointer(
  mouseEvent: ReactMouseEvent<HTMLButtonElement>,
  hourHeight: number,
): number {
  if (mouseEvent.detail === 0) return KEYBOARD_CREATE_HOUR * MINUTES_PER_HOUR

  const rect = mouseEvent.currentTarget.getBoundingClientRect()
  const offsetY = mouseEvent.clientY - rect.top
  const safeHourHeight = hourHeight > 0 ? hourHeight : DEFAULT_HOUR_HEIGHT
  const rawMinutes = (offsetY / safeHourHeight) * MINUTES_PER_HOUR
  if (!Number.isFinite(rawMinutes)) return KEYBOARD_CREATE_HOUR * MINUTES_PER_HOUR

  const snapped = Math.round(rawMinutes / SNAP_MINUTES) * SNAP_MINUTES
  return clamp(snapped, 0, MINUTES_PER_DAY - SNAP_MINUTES)
}

/**
 * Openingspositie van het raster: de huidige tijd als vandaag in beeld is,
 * anders circa 07:00. Er blijft een half uur zichtbaar boven het doel.
 */
function initialScrollTop(hourHeight: number, showsToday: boolean): number {
  const reference = new Date()
  const hour = showsToday
    ? reference.getHours() + reference.getMinutes() / MINUTES_PER_HOUR
    : DEFAULT_SCROLL_HOUR
  return Math.max(0, (hour - 0.5) * hourHeight)
}

/**
 * De werkelijke waarde van `--hour-height` in pixels. Alleen `px` en `rem`
 * worden ondersteund; alles anders (of een omgeving zonder `getComputedStyle`,
 * zoals een test in jsdom) valt terug op de standaardhoogte, die gelijk is aan
 * de waarde in WeekView.css.
 */
function readHourHeight(element: HTMLElement | null): number {
  if (element === null) return DEFAULT_HOUR_HEIGHT
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return DEFAULT_HOUR_HEIGHT
  }

  const raw = window.getComputedStyle(element).getPropertyValue('--hour-height').trim()
  const match = /^(\d*\.?\d+)(px|rem)?$/.exec(raw)
  if (match === null) return DEFAULT_HOUR_HEIGHT

  const amount = Number.parseFloat(match[1] ?? '')
  if (!Number.isFinite(amount) || amount <= 0) return DEFAULT_HOUR_HEIGHT

  return (match[2] ?? 'px') === 'rem' ? amount * rootFontSize() : amount
}

/** Basis voor rem-waarden; 16px als de omgeving niets bruikbaars teruggeeft. */
function rootFontSize(): number {
  if (typeof document === 'undefined') return 16
  const size = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize)
  return Number.isFinite(size) && size > 0 ? size : 16
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

/** Houdt de inline `calc()`-waarden kort en stabiel tussen renders. */
function percentage(value: number): string {
  return value.toFixed(4).replace(/\.?0+$/, '')
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
