import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CalendarEvent, CalendarState, Category } from '../types'
import { parseLocal } from './date'
import { DEFAULT_CATEGORIES, STORAGE_KEY, createId, loadState, sanitizeState, saveState } from './storage'

/* ------------------------------------------------------------------ *
 * Hulpjes
 * ------------------------------------------------------------------ */

const DAY_MS = 24 * 60 * 60 * 1000

/** Element op index, met een duidelijke fout in plaats van `undefined`. */
function itemAt<T>(items: readonly T[], index: number): T {
  const item = items[index]
  if (item === undefined) throw new Error(`Geen element op index ${index}`)
  return item
}

function only(state: CalendarState | null): CalendarEvent {
  if (state === null) throw new Error('Verwachtte een staat, kreeg null')
  expect(state.events).toHaveLength(1)
  return itemAt(state.events, 0)
}

function stateOf(state: CalendarState | null): CalendarState {
  if (state === null) throw new Error('Verwachtte een staat, kreeg null')
  return state
}

function ms(value: string): number {
  return parseLocal(value).getTime()
}

/** Een geldig ruw evenement waarvan tests losse velden kapotmaken. */
function rawEvent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'evt_1',
    title: 'Overleg',
    description: 'Korte stand-up',
    location: 'Zaal 2',
    allDay: false,
    start: '2026-09-21T09:00',
    end: '2026-09-21T10:00',
    categoryId: 'cat_werk',
    recurrence: { freq: 'none', interval: 1, end: { kind: 'never' } },
    exceptions: [],
    createdAt: '2026-09-01T08:00:00.000Z',
    updatedAt: '2026-09-01T08:00:00.000Z',
    ...overrides,
  }
}

function rawState(events: unknown[], categories?: unknown): Record<string, unknown> {
  return categories === undefined ? { events } : { events, categories }
}

function write(value: string): void {
  localStorage.setItem(STORAGE_KEY, value)
}

/** Vervangt `localStorage` door een stub die bij elke toegang gooit. */
function stubBrokenStorage(error: unknown): void {
  const thrower = (): never => {
    throw error
  }
  vi.stubGlobal('localStorage', {
    length: 0,
    getItem: thrower,
    setItem: thrower,
    removeItem: thrower,
    clear: thrower,
    key: thrower,
  })
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

/* ------------------------------------------------------------------ *
 * Constanten
 * ------------------------------------------------------------------ */

describe('STORAGE_KEY en DEFAULT_CATEGORIES', () => {
  it('gebruikt een versienummer in de opslagsleutel', () => {
    expect(STORAGE_KEY).toBe('evenementenkalender.v1')
  })

  it('levert minstens vijf categorieën met de verwachte namen', () => {
    expect(DEFAULT_CATEGORIES.length).toBeGreaterThanOrEqual(5)
    const names = DEFAULT_CATEGORIES.map((category) => category.name)
    expect(names).toEqual(expect.arrayContaining(['Werk', 'Persoonlijk', 'Verjaardag', 'Feest', 'Vakantie']))
  })

  it('heeft unieke id\'s en geldige, onderling verschillende hexkleuren', () => {
    const ids = DEFAULT_CATEGORIES.map((category) => category.id)
    const colors = DEFAULT_CATEGORIES.map((category) => category.color)

    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(colors).size).toBe(colors.length)
    for (const color of colors) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/)
    }
    for (const id of ids) {
      expect(id).not.toBe('')
    }
  })
})

/* ------------------------------------------------------------------ *
 * createId
 * ------------------------------------------------------------------ */

describe('createId', () => {
  it('gebruikt standaard het voorvoegsel "id"', () => {
    expect(createId()).toMatch(/^id_.+/)
  })

  it('neemt een eigen voorvoegsel over', () => {
    expect(createId('evt')).toMatch(/^evt_.+/)
    expect(createId('cat')).toMatch(/^cat_.+/)
  })

  it('botst niet over duizend aanroepen', () => {
    const ids = new Set<string>()
    for (let index = 0; index < 1000; index += 1) ids.add(createId('evt'))
    expect(ids.size).toBe(1000)
  })

  it('valt terug op teller plus toeval zonder crypto.randomUUID', () => {
    vi.stubGlobal('crypto', {})
    const ids = new Set<string>()
    for (let index = 0; index < 500; index += 1) ids.add(createId('evt'))

    expect(ids.size).toBe(500)
    for (const id of ids) expect(id).toMatch(/^evt_[0-9a-z]+$/)
  })

  it('werkt ook als crypto volledig ontbreekt', () => {
    vi.stubGlobal('crypto', undefined)
    expect(createId('cat')).toMatch(/^cat_[0-9a-z]+$/)
    expect(createId('cat')).not.toBe(createId('cat'))
  })
})

/* ------------------------------------------------------------------ *
 * sanitizeState — onbruikbare invoer
 * ------------------------------------------------------------------ */

describe('sanitizeState — fundamenteel onbruikbare invoer', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['een string', 'evenementen'],
    ['een getal', 42],
    ['een boolean', true],
    ['een array', []],
    ['een leeg object', {}],
    ['events als string', { events: 'geen array' }],
    ['events als object', { events: { 0: 'x' } }],
    ['events als null', { events: null }],
  ])('geeft null bij %s', (_label, raw) => {
    expect(sanitizeState(raw)).toBeNull()
  })
})

/* ------------------------------------------------------------------ *
 * sanitizeState — categorieën
 * ------------------------------------------------------------------ */

describe('sanitizeState — categorieën', () => {
  it('valt terug op de standaardcategorieën als ze ontbreken', () => {
    const state = stateOf(sanitizeState({ events: [] }))
    expect(state.categories).toEqual(DEFAULT_CATEGORIES)
  })

  it('valt terug op de standaardcategorieën bij een lege of onbruikbare lijst', () => {
    expect(stateOf(sanitizeState(rawState([], []))).categories).toEqual(DEFAULT_CATEGORIES)
    expect(stateOf(sanitizeState(rawState([], 'rommel'))).categories).toEqual(DEFAULT_CATEGORIES)
    expect(stateOf(sanitizeState(rawState([], [null, 7, { name: 'Geen id' }]))).categories).toEqual(
      DEFAULT_CATEGORIES,
    )
  })

  it('geeft kopieën terug, zodat DEFAULT_CATEGORIES niet muteerbaar is', () => {
    const state = stateOf(sanitizeState({ events: [] }))
    const first = itemAt(state.categories, 0)
    first.name = 'Gewijzigd'

    expect(itemAt(DEFAULT_CATEGORIES, 0).name).toBe('Werk')
  })

  it('herstelt een ontbrekende naam en een kapotte kleur', () => {
    const state = stateOf(
      sanitizeState(rawState([], [{ id: 'cat_a' }, { id: 'cat_b', name: '  ', color: 'blauw' }])),
    )

    expect(state.categories).toHaveLength(2)
    expect(itemAt(state.categories, 0).name).toBe('Naamloze categorie')
    expect(itemAt(state.categories, 0).color).toMatch(/^#[0-9a-f]{6}$/)
    expect(itemAt(state.categories, 1).name).toBe('Naamloze categorie')
    expect(itemAt(state.categories, 1).color).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('behoudt geldige kleuren, genormaliseerd naar kleine letters', () => {
    const state = stateOf(sanitizeState(rawState([], [{ id: 'cat_a', name: 'Sport', color: '#AABBCC' }])))
    expect(itemAt(state.categories, 0)).toEqual<Category>({ id: 'cat_a', name: 'Sport', color: '#aabbcc' })
  })

  it('ontdubbelt categorieën met hetzelfde id en trimt het id', () => {
    const state = stateOf(
      sanitizeState(
        rawState(
          [],
          [
            { id: ' cat_a ', name: 'Eerste', color: '#111111' },
            { id: 'cat_a', name: 'Tweede', color: '#222222' },
          ],
        ),
      ),
    )

    expect(state.categories).toHaveLength(1)
    expect(itemAt(state.categories, 0).name).toBe('Eerste')
    expect(itemAt(state.categories, 0).id).toBe('cat_a')
  })
})

/* ------------------------------------------------------------------ *
 * sanitizeState — evenementen
 * ------------------------------------------------------------------ */

describe('sanitizeState — evenementen', () => {
  const categories = [
    { id: 'cat_werk', name: 'Werk', color: '#3b82f6' },
    { id: 'cat_vrij', name: 'Vrij', color: '#10b981' },
  ]

  it('gooit alleen het kapotte evenement weg, niet de hele staat', () => {
    const state = stateOf(
      sanitizeState(
        rawState(
          [
            rawEvent({ id: 'evt_ok', title: 'Geldig' }),
            null,
            'geen object',
            42,
            rawEvent({ id: 'evt_geen_titel', title: '   ' }),
            rawEvent({ id: 'evt_geen_titel2', title: 123 }),
            rawEvent({ id: 'evt_kapotte_start', start: 'gisteren' }),
            rawEvent({ id: 'evt_onmogelijke_start', start: '2026-02-30T09:00' }),
            rawEvent({ id: 'evt_start_ontbreekt', start: undefined }),
          ],
          categories,
        ),
      ),
    )

    expect(state.events.map((event) => event.id)).toEqual(['evt_ok'])
  })

  it('trimt de titel en vult ontbrekende optionele velden met standaardwaarden', () => {
    const event = only(
      sanitizeState(
        rawState(
          [
            {
              id: 'evt_kaal',
              title: '  Lunchwandeling  ',
              start: '2026-09-21T12:00',
              categoryId: 'cat_werk',
            },
          ],
          categories,
        ),
      ),
    )

    expect(event.title).toBe('Lunchwandeling')
    expect(event.description).toBe('')
    expect(event.location).toBe('')
    expect(event.allDay).toBe(false)
    expect(event.recurrence).toEqual({ freq: 'none', interval: 1, end: { kind: 'never' } })
    expect(event.exceptions).toEqual([])
    expect(typeof event.createdAt).toBe('string')
    expect(typeof event.updatedAt).toBe('string')
    expect(event.createdAt).not.toBe('')
  })

  it('normaliseert een datum-only start naar middernacht', () => {
    const event = only(sanitizeState(rawState([rawEvent({ start: '2026-09-21', end: undefined })], categories)))
    expect(event.start).toBe('2026-09-21T00:00')
  })

  it('knipt seconden van een start met secondenprecisie', () => {
    const event = only(
      sanitizeState(rawState([rawEvent({ start: '2026-09-21T09:00:45', end: '2026-09-21T10:30:15' })], categories)),
    )
    expect(event.start).toBe('2026-09-21T09:00')
    expect(event.end).toBe('2026-09-21T10:30')
  })

  it('verwijst naar de eerste categorie bij een onbekende of ontbrekende categoryId', () => {
    const state = stateOf(
      sanitizeState(
        rawState(
          [
            rawEvent({ id: 'evt_a', categoryId: 'cat_bestaat_niet' }),
            rawEvent({ id: 'evt_b', categoryId: undefined }),
            rawEvent({ id: 'evt_c', categoryId: 99 }),
            rawEvent({ id: 'evt_d', categoryId: 'cat_vrij' }),
          ],
          categories,
        ),
      ),
    )

    expect(state.events.map((event) => event.categoryId)).toEqual(['cat_werk', 'cat_werk', 'cat_werk', 'cat_vrij'])
  })

  it('genereert een id wanneer die ontbreekt en ontdubbelt gelijke id\'s', () => {
    const state = stateOf(
      sanitizeState(
        rawState(
          [
            rawEvent({ id: undefined, title: 'Zonder id' }),
            rawEvent({ id: 'evt_zelfde', title: 'Eerste' }),
            rawEvent({ id: 'evt_zelfde', title: 'Tweede' }),
          ],
          categories,
        ),
      ),
    )

    const ids = state.events.map((event) => event.id)
    expect(ids).toHaveLength(3)
    expect(new Set(ids).size).toBe(3)
    for (const id of ids) expect(id).not.toBe('')
  })
})

/* ------------------------------------------------------------------ *
 * sanitizeState — start en eind
 * ------------------------------------------------------------------ */

describe('sanitizeState — start en eind', () => {
  it('zet een eind vóór de start terug op een uur na de start', () => {
    const event = only(
      sanitizeState(rawState([rawEvent({ start: '2026-09-21T14:00', end: '2026-09-21T09:00' })])),
    )

    expect(ms(event.end)).toBeGreaterThanOrEqual(ms(event.start))
    expect(event.start).toBe('2026-09-21T14:00')
    expect(event.end).toBe('2026-09-21T15:00')
  })

  it('vult een ontbrekend of onleesbaar eind aan', () => {
    const missing = only(sanitizeState(rawState([rawEvent({ end: undefined })])))
    const broken = only(sanitizeState(rawState([rawEvent({ end: 'morgenmiddag' })])))

    expect(missing.end).toBe('2026-09-21T10:00')
    expect(broken.end).toBe('2026-09-21T10:00')
  })

  it('laat een geldig eind ongemoeid, ook over de dagrand heen', () => {
    const event = only(
      sanitizeState(rawState([rawEvent({ start: '2026-09-21T22:00', end: '2026-09-22T02:30' })])),
    )

    expect(event.start).toBe('2026-09-21T22:00')
    expect(event.end).toBe('2026-09-22T02:30')
  })

  it('rekt een hele-dag-event op tot T00:00 – T23:59', () => {
    const event = only(
      sanitizeState(rawState([rawEvent({ allDay: true, start: '2026-09-21T09:15', end: '2026-09-21T11:45' })])),
    )

    expect(event.allDay).toBe(true)
    expect(event.start).toBe('2026-09-21T00:00')
    expect(event.end).toBe('2026-09-21T23:59')
  })

  it('behoudt de einddag van een meerdaags hele-dag-event', () => {
    const event = only(
      sanitizeState(rawState([rawEvent({ allDay: true, start: '2026-09-21', end: '2026-09-24' })])),
    )

    expect(event.start).toBe('2026-09-21T00:00')
    expect(event.end).toBe('2026-09-24T23:59')
  })

  it('herstelt een hele-dag-event waarvan het eind vóór de start ligt', () => {
    const event = only(
      sanitizeState(rawState([rawEvent({ allDay: true, start: '2026-09-21', end: '2026-09-19' })])),
    )

    expect(event.start).toBe('2026-09-21T00:00')
    expect(event.end).toBe('2026-09-21T23:59')
    expect(ms(event.end)).toBeGreaterThanOrEqual(ms(event.start))
  })

  it('ziet alleen een echte true als hele dag', () => {
    const event = only(sanitizeState(rawState([rawEvent({ allDay: 'ja' })])))
    expect(event.allDay).toBe(false)
  })
})

/* ------------------------------------------------------------------ *
 * sanitizeState — herhaling
 * ------------------------------------------------------------------ */

describe('sanitizeState — herhaling', () => {
  function recurrenceOf(raw: unknown): CalendarEvent['recurrence'] {
    return only(sanitizeState(rawState([rawEvent({ recurrence: raw })]))).recurrence
  }

  it('klemt het interval op minstens 1', () => {
    expect(recurrenceOf({ freq: 'weekly', interval: 0, end: { kind: 'never' } }).interval).toBe(1)
    expect(recurrenceOf({ freq: 'weekly', interval: -5, end: { kind: 'never' } }).interval).toBe(1)
    expect(recurrenceOf({ freq: 'weekly', interval: 'twee', end: { kind: 'never' } }).interval).toBe(1)
    expect(recurrenceOf({ freq: 'weekly', interval: Number.NaN, end: { kind: 'never' } }).interval).toBe(1)
    expect(recurrenceOf({ freq: 'weekly', interval: Number.POSITIVE_INFINITY, end: { kind: 'never' } }).interval).toBe(1)
    expect(recurrenceOf({ freq: 'weekly', interval: undefined, end: { kind: 'never' } }).interval).toBe(1)
    expect(recurrenceOf({ freq: 'weekly', interval: 2.7, end: { kind: 'never' } }).interval).toBe(2)
    expect(recurrenceOf({ freq: 'weekly', interval: 3, end: { kind: 'never' } }).interval).toBe(3)
  })

  it('valt terug op geen herhaling bij rommel of een onbekende frequentie', () => {
    const none = { freq: 'none', interval: 1, end: { kind: 'never' } }
    expect(recurrenceOf(undefined)).toEqual(none)
    expect(recurrenceOf(null)).toEqual(none)
    expect(recurrenceOf('weekly')).toEqual(none)
    expect(recurrenceOf({ freq: 'elk kwartaal', interval: 1, end: { kind: 'never' } })).toEqual(none)
    expect(recurrenceOf({ interval: 4 })).toEqual(none)
  })

  it('houdt byWeekday alleen bij wekelijks, ontdubbeld en gesorteerd', () => {
    const weekly = recurrenceOf({
      freq: 'weekly',
      interval: 1,
      byWeekday: [4, 1, 1, 9, -2, 'ma', null, 2.9],
      end: { kind: 'never' },
    })
    expect(weekly.byWeekday).toEqual([1, 2, 4])

    const monthly = recurrenceOf({ freq: 'monthly', interval: 1, byWeekday: [1], end: { kind: 'never' } })
    expect(monthly.byWeekday).toBeUndefined()

    const emptyWeekly = recurrenceOf({ freq: 'weekly', interval: 1, byWeekday: 'ma,di', end: { kind: 'never' } })
    expect(emptyWeekly.byWeekday).toBeUndefined()
  })

  it('normaliseert het einde van de reeks', () => {
    expect(recurrenceOf({ freq: 'daily', interval: 1, end: { kind: 'until', until: '2026-12-31' } }).end).toEqual({
      kind: 'until',
      until: '2026-12-31',
    })
    expect(
      recurrenceOf({ freq: 'daily', interval: 1, end: { kind: 'until', until: '2026-12-31T18:00' } }).end,
    ).toEqual({ kind: 'until', until: '2026-12-31' })
    expect(recurrenceOf({ freq: 'daily', interval: 1, end: { kind: 'until', until: 'ooit' } }).end).toEqual({
      kind: 'never',
    })
    expect(recurrenceOf({ freq: 'daily', interval: 1, end: { kind: 'count', count: 5 } }).end).toEqual({
      kind: 'count',
      count: 5,
    })
    expect(recurrenceOf({ freq: 'daily', interval: 1, end: { kind: 'count', count: 3.9 } }).end).toEqual({
      kind: 'count',
      count: 3,
    })
    expect(recurrenceOf({ freq: 'daily', interval: 1, end: { kind: 'count', count: 0 } }).end).toEqual({
      kind: 'never',
    })
    expect(recurrenceOf({ freq: 'daily', interval: 1, end: { kind: 'count', count: 'veel' } }).end).toEqual({
      kind: 'never',
    })
    expect(recurrenceOf({ freq: 'daily', interval: 1, end: 'nooit' }).end).toEqual({ kind: 'never' })
    expect(recurrenceOf({ freq: 'daily', interval: 1 }).end).toEqual({ kind: 'never' })
  })
})

/* ------------------------------------------------------------------ *
 * sanitizeState — uitzonderingen
 * ------------------------------------------------------------------ */

describe('sanitizeState — uitzonderingen', () => {
  function exceptionsOf(raw: unknown): string[] {
    return only(sanitizeState(rawState([rawEvent({ exceptions: raw })]))).exceptions
  }

  it('maakt van niet-arrays een lege array', () => {
    expect(exceptionsOf(undefined)).toEqual([])
    expect(exceptionsOf(null)).toEqual([])
    expect(exceptionsOf(42)).toEqual([])
    expect(exceptionsOf({ 0: '2026-09-21' })).toEqual([])
  })

  it('verpakt een losse datumstring in een array', () => {
    expect(exceptionsOf('2026-09-21')).toEqual(['2026-09-21'])
  })

  it('filtert rommel eruit en normaliseert, ontdubbelt en sorteert de rest', () => {
    expect(
      exceptionsOf(['2026-09-23', null, 7, '2026-09-21T10:00', 'volgende week', '2026-09-21', '2026-02-30']),
    ).toEqual(['2026-09-21', '2026-09-23'])
  })
})

/* ------------------------------------------------------------------ *
 * loadState
 * ------------------------------------------------------------------ */

describe('loadState — demostaat', () => {
  it('levert een gevulde demostaat zonder opgeslagen data', () => {
    const state = loadState()

    expect(state.categories).toEqual(DEFAULT_CATEGORIES)
    expect(state.events.length).toBeGreaterThanOrEqual(8)
  })

  it('plaatst de voorbeelden rond de geprikte dag en is deterministisch', () => {
    // Als enige test in de suite leunde deze op de systeemklok. Met een geprikte
    // klok legt hij vast wat er werkelijk toe doet: de demostaat ligt rond de
    // gegeven dag, spreidt zich over meerdere dagen en is reproduceerbaar.
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 8, 20, 12, 0, 0))
    try {
      const events = loadState().events
      expect(events.length).toBeGreaterThanOrEqual(8)

      const now = Date.now()
      const offsets = events.map((event) => Math.round((ms(event.start) - now) / DAY_MS))

      // Rond vandaag: iets in het verleden, het meeste in de komende weken.
      expect(Math.min(...offsets)).toBeGreaterThan(-8)
      expect(Math.max(...offsets)).toBeLessThan(40)
      // Niet alle voorbeelden op één hoop: de demo moet de weergaven vullen.
      expect(new Set(offsets).size).toBeGreaterThanOrEqual(4)

      for (const event of events) {
        expect(ms(event.end)).toBeGreaterThanOrEqual(ms(event.start))
      }

      // Twee keer laden bij dezelfde klok levert dezelfde data op.
      const opnieuw = loadState().events
      expect(opnieuw.map((event) => event.start)).toEqual(events.map((event) => event.start))
    } finally {
      vi.useRealTimers()
    }
  })

  it('bevat een wekelijkse reeks, een hele dag, een jaarlijkse reeks en een meerdaags evenement', () => {
    const events = loadState().events

    const weekly = events.filter((event) => event.recurrence.freq === 'weekly')
    expect(weekly.length).toBeGreaterThanOrEqual(1)
    expect(itemAt(weekly, 0).recurrence.interval).toBeGreaterThanOrEqual(1)

    expect(events.some((event) => event.allDay)).toBe(true)
    expect(events.some((event) => event.recurrence.freq === 'yearly')).toBe(true)
    expect(events.some((event) => event.start.slice(0, 10) !== event.end.slice(0, 10))).toBe(true)
  })

  it('verwijst met elk voorbeeld naar een bestaande categorie en heeft unieke id\'s', () => {
    const state = loadState()
    const ids = new Set(state.categories.map((category) => category.id))

    for (const event of state.events) {
      expect(ids.has(event.categoryId)).toBe(true)
      expect(event.title.trim()).not.toBe('')
    }
    expect(new Set(state.events.map((event) => event.id)).size).toBe(state.events.length)
  })

  it('levert een demostaat op die sanitizeState ongewijzigd doorlaat', () => {
    const demo = loadState()
    const roundTripped = sanitizeState(JSON.parse(JSON.stringify(demo)) as unknown)

    expect(roundTripped).not.toBeNull()
    expect(roundTripped).toEqual(demo)
  })
})

describe('loadState — opgeslagen data', () => {
  it('leest een geldige opgeslagen staat terug', () => {
    const stored: CalendarState = {
      events: [
        {
          id: 'evt_bewaard',
          title: 'Bewaard overleg',
          description: '',
          location: '',
          allDay: false,
          start: '2026-10-05T09:00',
          end: '2026-10-05T10:00',
          categoryId: 'cat_werk',
          recurrence: { freq: 'none', interval: 1, end: { kind: 'never' } },
          exceptions: [],
          createdAt: '2026-09-01T00:00:00.000Z',
          updatedAt: '2026-09-01T00:00:00.000Z',
        },
      ],
      categories: DEFAULT_CATEGORIES,
    }
    write(JSON.stringify(stored))

    expect(loadState()).toEqual(stored)
  })

  it('respecteert een bewust leeggemaakte agenda', () => {
    write(JSON.stringify({ events: [], categories: DEFAULT_CATEGORIES }))

    const state = loadState()
    expect(state.events).toEqual([])
    expect(state.categories).toEqual(DEFAULT_CATEGORIES)
  })

  it('valt terug op de demostaat bij corrupte JSON', () => {
    write('{"events": [ {')

    const state = loadState()
    expect(state.events.length).toBeGreaterThanOrEqual(8)
  })

  it.each([
    ['een JSON-string', '"zomaar tekst"'],
    ['een JSON-array', '[1, 2, 3]'],
    ['JSON null', 'null'],
    ['een object zonder events', '{"categories": []}'],
    ['een lege string', ''],
  ])('valt terug op de demostaat bij %s', (_label, payload) => {
    write(payload)

    const state = loadState()
    expect(state.events.length).toBeGreaterThanOrEqual(8)
    expect(state.categories).toEqual(DEFAULT_CATEGORIES)
  })

  it('saneert opgeslagen data die deels kapot is', () => {
    write(
      JSON.stringify({
        events: [
          { id: 'evt_goed', title: 'Nog goed', start: '2026-10-05T09:00', categoryId: 'cat_onbekend' },
          { id: 'evt_slecht', start: '2026-10-05T09:00' },
        ],
        categories: 'weg',
      }),
    )

    const state = loadState()
    expect(state.events).toHaveLength(1)
    expect(itemAt(state.events, 0).categoryId).toBe(itemAt(DEFAULT_CATEGORIES, 0).id)
    expect(state.categories).toEqual(DEFAULT_CATEGORIES)
  })

  it('valt terug op de demostaat als localStorage gooit', () => {
    stubBrokenStorage(new DOMException('Toegang geweigerd', 'SecurityError'))

    const state = loadState()
    expect(state.events.length).toBeGreaterThanOrEqual(8)
    expect(state.categories).toEqual(DEFAULT_CATEGORIES)
  })

  it('valt terug op de demostaat als localStorage helemaal ontbreekt', () => {
    vi.stubGlobal('localStorage', undefined)

    const state = loadState()
    expect(state.events.length).toBeGreaterThanOrEqual(8)
  })
})

/* ------------------------------------------------------------------ *
 * saveState
 * ------------------------------------------------------------------ */

describe('saveState', () => {
  const state: CalendarState = { events: [], categories: DEFAULT_CATEGORIES }

  it('schrijft de staat als JSON onder STORAGE_KEY', () => {
    saveState(state)

    const raw = localStorage.getItem(STORAGE_KEY)
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw ?? 'null')).toEqual(state)
  })

  it('maakt een volledige heen-en-weerreis met loadState', () => {
    const demo = loadState()
    saveState(demo)

    expect(loadState()).toEqual(demo)
  })

  it('faalt stil met een waarschuwing bij een volle quota', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    stubBrokenStorage(new DOMException('Quota overschreden', 'QuotaExceededError'))

    expect(() => saveState(state)).not.toThrow()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('faalt stil met een waarschuwing zonder localStorage', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('localStorage', undefined)

    expect(() => saveState(state)).not.toThrow()
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
