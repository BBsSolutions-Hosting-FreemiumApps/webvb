import { useCallback } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import type { Category, Occurrence } from '../types'
import {
  MONTH_LABELS,
  WEEKDAY_LABELS_LONG,
  formatTimeRange,
  isSameDay,
  toTimeString,
} from '../lib/date'
import './EventChip.css'

export interface EventChipProps {
  occurrence: Occurrence
  category: Category | undefined
  /** 'compact' voor het maandraster, 'block' voor de weekweergave, 'row' voor de agenda. */
  variant: 'compact' | 'block' | 'row'
  onSelect(occurrence: Occurrence): void
  style?: CSSProperties
}

/** Onder deze hoogte (px) past de tijdregel niet meer in een blokchip. */
const DENSE_BLOCK_HEIGHT_PX = 34

/** Titel van een event zonder bruikbare tekst. */
const UNTITLED = '(naamloos)'

/** Kandidaat-tekstkleuren op een gevulde categoriekleur. */
const ON_COLOR_LIGHT = '#ffffff'
const ON_COLOR_DARK = '#15181f'

/** WCAG 1.4.3 voor gewone tekst: de chiptekst staat op --text-xs (12px). */
const MIN_TEXT_CONTRAST = 4.5

/** Stapgrootte waarmee een te bleke categoriekleur wordt bijgesteld. */
const ADJUST_STEP = 0.08

/** Bovengrens op het aantal bijstelstappen; 24 stappen halen altijd zwart/wit. */
const MAX_ADJUST_STEPS = 24

/** Hoeveel letters van de categorienaam er in de punt van een compacte chip passen. */
const INITIALS_LENGTH = 2

type Rgb = readonly [number, number, number]

/** `#abc`, `#aabbcc` en de 4-/8-cijferige varianten met alfa. */
function parseHexColor(value: string): Rgb | null {
  const hex = value.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]+$/.test(hex)) return null

  let rr: string
  let gg: string
  let bb: string

  if (hex.length === 3 || hex.length === 4) {
    const r = hex.charAt(0)
    const g = hex.charAt(1)
    const b = hex.charAt(2)
    rr = `${r}${r}`
    gg = `${g}${g}`
    bb = `${b}${b}`
  } else if (hex.length === 6 || hex.length === 8) {
    rr = hex.slice(0, 2)
    gg = hex.slice(2, 4)
    bb = hex.slice(4, 6)
  } else {
    return null
  }

  return [Number.parseInt(rr, 16), Number.parseInt(gg, 16), Number.parseInt(bb, 16)]
}

/** Genormaliseerde `#rrggbb`-notatie. */
function toHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

/** Lineaire waarde van een kanaal volgens WCAG 2.1. */
function channelLuminance(channel: number): number {
  const ratio = channel / 255
  return ratio <= 0.04045 ? ratio / 12.92 : Math.pow((ratio + 0.055) / 1.055, 2.4)
}

/** Relatieve luminantie (0 = zwart, 1 = wit). */
function relativeLuminance(rgb: Rgb): number {
  return (
    0.2126 * channelLuminance(rgb[0]) +
    0.7152 * channelLuminance(rgb[1]) +
    0.0722 * channelLuminance(rgb[2])
  )
}

function contrastRatio(a: number, b: number): number {
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

/** Schuift een kleur `ADJUST_STEP` richting zwart. */
function darken(rgb: Rgb): Rgb {
  return [
    Math.max(0, Math.round(rgb[0] * (1 - ADJUST_STEP))),
    Math.max(0, Math.round(rgb[1] * (1 - ADJUST_STEP))),
    Math.max(0, Math.round(rgb[2] * (1 - ADJUST_STEP))),
  ]
}

/** Schuift een kleur `ADJUST_STEP` richting wit. */
function lighten(rgb: Rgb): Rgb {
  return [
    Math.min(255, Math.round(rgb[0] + (255 - rgb[0]) * ADJUST_STEP)),
    Math.min(255, Math.round(rgb[1] + (255 - rgb[1]) * ADJUST_STEP)),
    Math.min(255, Math.round(rgb[2] + (255 - rgb[2]) * ADJUST_STEP)),
  ]
}

/** Vulkleur plus de tekstkleur die daarop gegarandeerd 4.5:1 haalt. */
interface ChipColors {
  /** De (eventueel bijgestelde) kleur waarop tekst komt te staan. */
  fill: string
  /** Wit of bijna-zwart, afhankelijk van welke het beste contrast haalt. */
  on: string
}

/**
 * Leesbare combinatie van vul- en tekstkleur voor een gevulde chip.
 *
 * Eerst wordt de beste van de twee kandidaat-tekstkleuren gekozen (wit of
 * bijna-zwart). Haalt die op de categoriekleur zelf geen 4.5:1 — wat bij een
 * middentint zoals violet of een zelfgekozen middengrijs gebeurt — dan wordt de
 * *vulkleur* stap voor stap donkerder (bij witte tekst) of lichter (bij donkere
 * tekst) tot de verhouding wel gehaald wordt. Zo levert ook een door de
 * gebruiker gekozen kleur nooit onleesbare tekst op; de rand en de linkerbalk
 * van de chip blijven de onaangetaste categoriekleur tonen.
 */
function chipColors(background: Rgb): ChipColors {
  const onLight = parseHexColor(ON_COLOR_LIGHT)
  const onDark = parseHexColor(ON_COLOR_DARK)
  if (onLight === null || onDark === null) {
    return { fill: toHex(background), on: ON_COLOR_LIGHT }
  }

  const backgroundLuminance = relativeLuminance(background)
  const lightRatio = contrastRatio(backgroundLuminance, relativeLuminance(onLight))
  const darkRatio = contrastRatio(backgroundLuminance, relativeLuminance(onDark))
  const useDarkText = darkRatio > lightRatio

  const text = useDarkText ? onDark : onLight
  const textLuminance = relativeLuminance(text)

  let fill = background
  let steps = 0
  while (
    contrastRatio(relativeLuminance(fill), textLuminance) < MIN_TEXT_CONTRAST &&
    steps < MAX_ADJUST_STEPS
  ) {
    fill = useDarkText ? lighten(fill) : darken(fill)
    steps += 1
  }

  return { fill: toHex(fill), on: useDarkText ? ON_COLOR_DARK : ON_COLOR_LIGHT }
}

/**
 * Korte tekstvorm van de categorienaam voor in de punt van een compacte chip.
 * Zo draagt niet alleen de kleur de categorie — in het maandraster is de naam
 * anders uitsluitend in de toegankelijke naam te vinden, wat een ziende
 * gebruiker met kleurenblindheid niets biedt (WCAG 1.4.1).
 */
function categoryInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s-]+/u)
    .filter((word) => word.length > 0)

  if (words.length === 0) return ''
  if (words.length === 1) {
    return (words[0] ?? '').slice(0, INITIALS_LENGTH).toUpperCase()
  }

  return words
    .slice(0, INITIALS_LENGTH)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase()
}

/** Weekdag + dagnummer + maand, bv. `maandag 21 september`. */
function formatDayForLabel(date: Date): string {
  const weekday = WEEKDAY_LABELS_LONG[(date.getDay() + 6) % 7] ?? ''
  const month = MONTH_LABELS[date.getMonth()] ?? ''
  return `${weekday} ${date.getDate()} ${month}`.trim()
}

function isSameMinute(a: Date, b: Date): boolean {
  return (
    isSameDay(a, b) && a.getHours() === b.getHours() && a.getMinutes() === b.getMinutes()
  )
}

/** Gesproken tijdsaanduiding: `09:00 tot 10:30`, of alleen `09:00`. */
function formatTimeForLabel(start: Date, end: Date): string {
  if (isSameMinute(start, end)) return toTimeString(start)
  return `${toTimeString(start)} tot ${toTimeString(end)}`
}

/**
 * Toegankelijke naam, bv.
 * `Vergadering, maandag 21 september, 09:00 tot 10:30, categorie Werk`.
 */
function buildLabel(occurrence: Occurrence, title: string, categoryName: string | null): string {
  const parts: string[] = [title]
  const sameDay = isSameDay(occurrence.start, occurrence.end)

  if (occurrence.allDay) {
    if (sameDay) {
      parts.push(formatDayForLabel(occurrence.start), 'hele dag')
    } else {
      parts.push(
        `van ${formatDayForLabel(occurrence.start)} tot en met ${formatDayForLabel(occurrence.end)}`,
        'hele dag',
      )
    }
  } else if (sameDay) {
    parts.push(formatDayForLabel(occurrence.start))
    parts.push(formatTimeForLabel(occurrence.start, occurrence.end))
  } else {
    parts.push(
      `van ${formatDayForLabel(occurrence.start)} ${toTimeString(occurrence.start)} tot ${formatDayForLabel(occurrence.end)} ${toTimeString(occurrence.end)}`,
    )
  }

  parts.push(categoryName === null ? 'geen categorie' : `categorie ${categoryName}`)
  if (occurrence.isRecurring) parts.push('herhalende afspraak')

  return parts.join(', ')
}

/**
 * Is de blokchip te laag voor een aparte tijdregel? WeekView geeft de hoogte
 * mee via `style.height`; daaruit volgt de compacte variant. Bewust geen
 * container queries, zodat de chip ook los van zijn container klopt.
 */
function isDenseBlock(style: CSSProperties | undefined): boolean {
  if (style === undefined) return false

  const height = style.height
  if (typeof height === 'number') return height < DENSE_BLOCK_HEIGHT_PX
  if (typeof height !== 'string') return false

  const match = /^(\d*\.?\d+)(px|rem|em)?$/.exec(height.trim())
  if (match === null) return false

  const amount = Number.parseFloat(match[1] ?? '')
  if (!Number.isFinite(amount)) return false

  const pixels = (match[2] ?? 'px') === 'px' ? amount : amount * 16
  return pixels < DENSE_BLOCK_HEIGHT_PX
}

/** CSS-variabelen die de chip inkleurt met de categoriekleur. */
interface ChipStyle extends CSSProperties {
  '--chip-color'?: string
  '--chip-fill-color'?: string
  '--chip-on-color'?: string
}

/**
 * Eén evenement op de kalender. De categoriekleur is accent (linkerrand bij
 * `block` en `row`, een punt bij `compact`); hele-dag-events krijgen een
 * gevulde achtergrond met een berekende, leesbare tekstkleur. De naam van de
 * categorie staat altijd in de toegankelijke naam, zodat kleur nooit de enige
 * drager van betekenis is.
 */
export function EventChip({
  occurrence,
  category,
  variant,
  onSelect,
  style,
}: EventChipProps): JSX.Element {
  const handleClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>): void => {
      // De dagcel eronder opent anders ook nog het "nieuw event"-formulier.
      event.stopPropagation()
      onSelect(occurrence)
    },
    [onSelect, occurrence],
  )

  const { event } = occurrence
  const title = event.title.trim() === '' ? UNTITLED : event.title.trim()
  const categoryName = category === undefined ? null : category.name
  const rgb = category === undefined ? null : parseHexColor(category.color)

  const label = buildLabel(occurrence, title, categoryName)
  // De initialen maken de categorie ook zonder kleurwaarneming zichtbaar; de
  // volledige naam staat al in `label`, dus de punt blijft aria-hidden.
  const initials = categoryName === null ? '' : categoryInitials(categoryName)
  const filled = occurrence.allDay
  const dense = variant === 'block' && isDenseBlock(style)

  const chipStyle: ChipStyle = {}
  if (rgb !== null) {
    const colors = chipColors(rgb)
    chipStyle['--chip-color'] = toHex(rgb)
    chipStyle['--chip-fill-color'] = colors.fill
    chipStyle['--chip-on-color'] = colors.on
  }
  Object.assign(chipStyle, style)

  const timeText =
    variant === 'compact' && !occurrence.allDay
      ? toTimeString(occurrence.start)
      : formatTimeRange(occurrence.start, occurrence.end, occurrence.allDay)

  const className = [
    'event-chip',
    `event-chip--${variant}`,
    filled ? 'event-chip--filled' : '',
    dense ? 'event-chip--dense' : '',
  ]
    .filter((part) => part !== '')
    .join(' ')

  const repeatIcon = occurrence.isRecurring ? (
    <svg
      className="event-chip__repeat"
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
  ) : null

  return (
    <button
      type="button"
      className={className}
      style={chipStyle}
      onClick={handleClick}
      aria-label={label}
      title={label}
    >
      {variant === 'row' ? (
        <>
          <span className="event-chip__time">{timeText}</span>
          <span className="event-chip__body">
            <span className="event-chip__title">
              {title}
              {repeatIcon}
            </span>
            {event.location.trim() === '' ? null : (
              <span className="event-chip__meta">{event.location}</span>
            )}
          </span>
          {categoryName === null ? null : (
            <span className="event-chip__category">
              <span className="event-chip__dot" aria-hidden="true" />
              {categoryName}
            </span>
          )}
        </>
      ) : null}

      {variant === 'block' ? (
        <>
          <span className="event-chip__title">
            {title}
            {repeatIcon}
          </span>
          {dense ? null : <span className="event-chip__time">{timeText}</span>}
        </>
      ) : null}

      {variant === 'compact' ? (
        <>
          <span className="event-chip__dot" aria-hidden="true">
            {initials}
          </span>
          {occurrence.allDay ? null : <span className="event-chip__time">{timeText}</span>}
          <span className="event-chip__title">{title}</span>
        </>
      ) : null}
    </button>
  )
}
