import type { CalendarEvent, Occurrence } from '../types'
import { endOfDay, parseLocal, startOfDay, toLocalDateTime } from './date'
import { NO_RECURRENCE } from './recurrence'
import { groupByDate, layoutDayColumns, occurrencesInRange } from './occurrences'

/** Maandag 21 september 2026, 00:00. */
const WEEK_FROM = startOfDay(parseLocal('2026-09-21'))
/** Zondag 27 september 2026, 23:59:59.999. */
const WEEK_TO = endOfDay(parseLocal('2026-09-27'))

const BASE_EVENT: CalendarEvent = {
  id: 'evt',
  title: 'Afspraak',
  description: '',
  location: '',
  allDay: false,
  start: '2026-09-21T09:00',
  end: '2026-09-21T10:00',
  categoryId: 'werk',
  recurrence: NO_RECURRENCE,
  exceptions: [],
  createdAt: '2026-09-01T08:00',
  updatedAt: '2026-09-01T08:00',
}

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return { ...BASE_EVENT, ...overrides }
}

/** Verschijningen binnen de week van 21 t/m 27 september 2026. */
function inWeek(events: CalendarEvent[]): Occurrence[] {
  return occurrencesInRange(events, WEEK_FROM, WEEK_TO)
}

/** Verschijningen binnen één kalenderdag. */
function onDay(events: CalendarEvent[], day = '2026-09-21'): Occurrence[] {
  const anchor = parseLocal(day)
  return occurrencesInRange(events, startOfDay(anchor), endOfDay(anchor))
}

function titles(occurrences: Occurrence[]): string[] {
  return occurrences.map((o) => o.event.title)
}

function dates(occurrences: Occurrence[]): string[] {
  return occurrences.map((o) => o.date)
}

describe('occurrencesInRange', () => {
  it('bouwt een volledige verschijning voor een event binnen het venster', () => {
    const event = makeEvent({
      id: 'e1',
      title: 'Teamoverleg',
      start: '2026-09-22T09:00',
      end: '2026-09-22T10:30',
    })

    const result = inWeek([event])

    expect(result).toHaveLength(1)
    const [occurrence] = result
    expect(occurrence).toBeDefined()
    if (occurrence === undefined) return
    expect(occurrence.key).toBe('e1::2026-09-22')
    expect(occurrence.date).toBe('2026-09-22')
    expect(occurrence.event).toBe(event)
    expect(toLocalDateTime(occurrence.start)).toBe('2026-09-22T09:00')
    expect(toLocalDateTime(occurrence.end)).toBe('2026-09-22T10:30')
    expect(occurrence.allDay).toBe(false)
    expect(occurrence.isRecurring).toBe(false)
  })

  it('laat events buiten het venster weg', () => {
    const before = makeEvent({ id: 'voor', start: '2026-09-14T09:00', end: '2026-09-14T10:00' })
    const after = makeEvent({ id: 'na', start: '2026-09-28T09:00', end: '2026-09-28T10:00' })

    expect(inWeek([before, after])).toEqual([])
  })

  it('geeft een lege lijst bij een omgekeerd venster', () => {
    expect(occurrencesInRange([makeEvent()], WEEK_TO, WEEK_FROM)).toEqual([])
  })

  it('geeft een lege lijst zonder events', () => {
    expect(inWeek([])).toEqual([])
  })

  it('neemt een meerdaags event mee dat vóór het venster begint', () => {
    const event = makeEvent({
      id: 'conferentie',
      title: 'Conferentie',
      start: '2026-09-19T18:00',
      end: '2026-09-22T10:00',
    })

    const result = inWeek([event])

    expect(result).toHaveLength(1)
    expect(dates(result)).toEqual(['2026-09-19'])
    expect(result[0]?.key).toBe('conferentie::2026-09-19')
    expect(toLocalDateTime(result[0]?.end ?? new Date(NaN))).toBe('2026-09-22T10:00')
  })

  it('neemt een event mee dat het venster aan beide kanten overlapt', () => {
    const event = makeEvent({
      id: 'expo',
      title: 'Expo',
      start: '2026-09-01T00:00',
      end: '2026-10-31T23:59',
    })

    const result = inWeek([event])

    expect(result).toHaveLength(1)
    expect(result[0]?.date).toBe('2026-09-01')
  })

  it('neemt een meerdaags event mee dat ná de bovengrens doorloopt', () => {
    const event = makeEvent({
      id: 'kamp',
      title: 'Kamp',
      start: '2026-09-27T20:00',
      end: '2026-09-30T12:00',
    })

    expect(dates(inWeek([event]))).toEqual(['2026-09-27'])
  })

  it('laat een event weg dat precies op de ondergrens van het venster eindigt', () => {
    const touching = makeEvent({ id: 'feest', start: '2026-09-20T22:00', end: '2026-09-21T00:00' })
    const overlapping = makeEvent({
      id: 'laat',
      start: '2026-09-20T22:00',
      end: '2026-09-21T00:01',
    })

    expect(inWeek([touching])).toEqual([])
    expect(dates(inWeek([overlapping]))).toEqual(['2026-09-20'])
  })

  it('laat een event weg dat precies op de bovengrens van het venster begint', () => {
    const day = parseLocal('2026-09-21')
    const event = makeEvent({ id: 'avond', start: '2026-09-22T00:00', end: '2026-09-22T01:00' })

    expect(occurrencesInRange([event], startOfDay(day), parseLocal('2026-09-22T00:00'))).toEqual([])
  })

  it('neemt een momentaan event op de vensterrand mee', () => {
    const event = makeEvent({ id: 'stip', start: '2026-09-21T00:00', end: '2026-09-21T00:00' })

    const result = inWeek([event])

    expect(result).toHaveLength(1)
    expect(result[0]?.start.getTime()).toBe(result[0]?.end.getTime())
  })

  it('vouwt een dagelijkse reeks uit binnen het venster', () => {
    const event = makeEvent({
      id: 'dagelijks',
      title: 'Standup',
      start: '2026-09-21T09:00',
      end: '2026-09-21T09:15',
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'count', count: 10 } },
    })

    const result = inWeek([event])

    expect(dates(result)).toEqual([
      '2026-09-21',
      '2026-09-22',
      '2026-09-23',
      '2026-09-24',
      '2026-09-25',
      '2026-09-26',
      '2026-09-27',
    ])
    expect(new Set(result.map((o) => o.key)).size).toBe(7)
    expect(result.every((o) => o.isRecurring)).toBe(true)
    expect(result[0]?.key).toBe('dagelijks::2026-09-21')
  })

  it('respecteert exceptions uit de reeks', () => {
    const event = makeEvent({
      id: 'dagelijks',
      start: '2026-09-21T09:00',
      end: '2026-09-21T09:15',
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'never' } },
      exceptions: ['2026-09-23', '2026-09-25'],
    })

    expect(dates(inWeek([event]))).toEqual([
      '2026-09-21',
      '2026-09-22',
      '2026-09-24',
      '2026-09-26',
      '2026-09-27',
    ])
  })

  it('markeert een niet-herhalend event als niet-herhalend en een reeks wel', () => {
    const once = makeEvent({ id: 'eenmalig', start: '2026-09-22T09:00', end: '2026-09-22T10:00' })
    const series = makeEvent({
      id: 'reeks',
      start: '2026-09-23T09:00',
      end: '2026-09-23T10:00',
      recurrence: { freq: 'weekly', interval: 1, end: { kind: 'never' } },
    })

    const result = inWeek([once, series])

    expect(result.map((o) => o.isRecurring)).toEqual([false, true])
  })

  describe('filter', () => {
    const werk = makeEvent({
      id: 'werk',
      title: 'Kwartaalreview',
      description: 'Cijfers doornemen',
      location: 'Vergaderzaal Noord',
      categoryId: 'werk',
      start: '2026-09-22T09:00',
      end: '2026-09-22T10:00',
    })
    const prive = makeEvent({
      id: 'prive',
      title: 'Tandarts',
      description: 'Controle',
      location: 'Utrecht',
      categoryId: 'persoonlijk',
      start: '2026-09-23T09:00',
      end: '2026-09-23T10:00',
    })
    const feest = makeEvent({
      id: 'feest',
      title: 'Buurtfeest',
      description: 'Meenemen: salade',
      location: 'Plein',
      categoryId: 'feest',
      start: '2026-09-24T18:00',
      end: '2026-09-24T22:00',
    })
    const all = [werk, prive, feest]

    it('zoekt hoofdletterongevoelig in de titel', () => {
      const result = occurrencesInRange(all, WEEK_FROM, WEEK_TO, { query: 'TANDarts' })
      expect(titles(result)).toEqual(['Tandarts'])
    })

    it('zoekt in de omschrijving', () => {
      const result = occurrencesInRange(all, WEEK_FROM, WEEK_TO, { query: 'salade' })
      expect(titles(result)).toEqual(['Buurtfeest'])
    })

    it('zoekt in de locatie', () => {
      const result = occurrencesInRange(all, WEEK_FROM, WEEK_TO, { query: 'vergaderzaal' })
      expect(titles(result)).toEqual(['Kwartaalreview'])
    })

    it('geeft niets terug als de zoektekst nergens voorkomt', () => {
      expect(occurrencesInRange(all, WEEK_FROM, WEEK_TO, { query: 'zeilen' })).toEqual([])
    })

    it('filtert niet bij een lege of alleen-spaties zoektekst', () => {
      expect(occurrencesInRange(all, WEEK_FROM, WEEK_TO, { query: '' })).toHaveLength(3)
      expect(occurrencesInRange(all, WEEK_FROM, WEEK_TO, { query: '   ' })).toHaveLength(3)
    })

    it('houdt alleen events met een categorie uit de lijst', () => {
      const result = occurrencesInRange(all, WEEK_FROM, WEEK_TO, {
        categoryIds: ['werk', 'feest'],
      })
      expect(titles(result)).toEqual(['Kwartaalreview', 'Buurtfeest'])
    })

    it('filtert niet bij een lege of ontbrekende categorielijst', () => {
      expect(occurrencesInRange(all, WEEK_FROM, WEEK_TO, { categoryIds: [] })).toHaveLength(3)
      expect(occurrencesInRange(all, WEEK_FROM, WEEK_TO, {})).toHaveLength(3)
      expect(occurrencesInRange(all, WEEK_FROM, WEEK_TO, undefined)).toHaveLength(3)
    })

    it('combineert zoektekst en categorie', () => {
      expect(
        titles(
          occurrencesInRange(all, WEEK_FROM, WEEK_TO, {
            query: 'controle',
            categoryIds: ['persoonlijk'],
          }),
        ),
      ).toEqual(['Tandarts'])

      expect(
        occurrencesInRange(all, WEEK_FROM, WEEK_TO, {
          query: 'controle',
          categoryIds: ['werk'],
        }),
      ).toEqual([])
    })

    it('filtert elke verschijning van een reeks weg, niet alleen de eerste', () => {
      const series = makeEvent({
        id: 'reeks',
        title: 'Sportles',
        categoryId: 'persoonlijk',
        start: '2026-09-21T19:00',
        end: '2026-09-21T20:00',
        recurrence: { freq: 'daily', interval: 1, end: { kind: 'never' } },
      })

      expect(
        occurrencesInRange([series], WEEK_FROM, WEEK_TO, { categoryIds: ['werk'] }),
      ).toEqual([])
      expect(
        occurrencesInRange([series], WEEK_FROM, WEEK_TO, { categoryIds: ['persoonlijk'] }),
      ).toHaveLength(7)
    })
  })

  describe('sortering', () => {
    it('sorteert oplopend op starttijd', () => {
      const laat = makeEvent({ id: 'laat', title: 'Laat', start: '2026-09-22T16:00', end: '2026-09-22T17:00' })
      const vroeg = makeEvent({ id: 'vroeg', title: 'Vroeg', start: '2026-09-22T08:00', end: '2026-09-22T09:00' })
      const midden = makeEvent({ id: 'midden', title: 'Midden', start: '2026-09-22T12:00', end: '2026-09-22T13:00' })

      expect(titles(inWeek([laat, vroeg, midden]))).toEqual(['Vroeg', 'Midden', 'Laat'])
    })

    it('zet hele-dag-events vooraan bij een gelijke starttijd', () => {
      const timed = makeEvent({
        id: 'timed',
        title: 'Bijeenkomst',
        start: '2026-09-22T00:00',
        end: '2026-09-22T01:00',
      })
      const allDayB = makeEvent({
        id: 'congres',
        title: 'Congres',
        allDay: true,
        start: '2026-09-22T00:00',
        end: '2026-09-22T23:59',
      })
      const allDayA = makeEvent({
        id: 'markt',
        title: 'Avondmarkt',
        allDay: true,
        start: '2026-09-22T00:00',
        end: '2026-09-22T23:59',
      })

      expect(titles(inWeek([timed, allDayB, allDayA]))).toEqual([
        'Avondmarkt',
        'Congres',
        'Bijeenkomst',
      ])
    })

    it('sorteert bij een gelijke start en gelijk hele-dag-karakter alfabetisch op titel', () => {
      const z = makeEvent({ id: 'z', title: 'Zwemles', start: '2026-09-22T09:00', end: '2026-09-22T10:00' })
      const a = makeEvent({ id: 'a', title: 'Aerobics', start: '2026-09-22T09:00', end: '2026-09-22T10:00' })
      const m = makeEvent({ id: 'm', title: 'Muziekles', start: '2026-09-22T09:00', end: '2026-09-22T10:00' })

      expect(titles(inWeek([z, a, m]))).toEqual(['Aerobics', 'Muziekles', 'Zwemles'])
    })

    it('levert bij dezelfde invoer in een andere volgorde dezelfde uitkomst', () => {
      const events = [
        makeEvent({ id: 'b', title: 'Beta', start: '2026-09-22T09:00', end: '2026-09-22T10:00' }),
        makeEvent({ id: 'a', title: 'Alfa', start: '2026-09-22T09:00', end: '2026-09-22T10:00' }),
        makeEvent({ id: 'c', title: 'Gamma', start: '2026-09-21T09:00', end: '2026-09-21T10:00' }),
      ]

      const forward = inWeek(events).map((o) => o.key)
      const backward = inWeek([...events].reverse()).map((o) => o.key)

      expect(forward).toEqual(['c::2026-09-21', 'a::2026-09-22', 'b::2026-09-22'])
      expect(backward).toEqual(forward)
    })
  })
})

describe('groupByDate', () => {
  it('geeft een lege map bij lege invoer', () => {
    expect(groupByDate([]).size).toBe(0)
  })

  it('zet een meerdaags event op elke dag die het raakt, met dezelfde sleutel', () => {
    const event = makeEvent({
      id: 'beurs',
      title: 'Beurs',
      start: '2026-09-21T18:00',
      end: '2026-09-24T09:00',
    })

    const grouped = groupByDate(inWeek([event]))

    expect([...grouped.keys()]).toEqual([
      '2026-09-21',
      '2026-09-22',
      '2026-09-23',
      '2026-09-24',
    ])
    for (const bucket of grouped.values()) {
      expect(bucket).toHaveLength(1)
      expect(bucket[0]?.key).toBe('beurs::2026-09-21')
    }
  })

  it('rekent een event dat om middernacht eindigt niet mee op de volgende dag', () => {
    const event = makeEvent({ id: 'feest', start: '2026-09-21T20:00', end: '2026-09-22T00:00' })

    expect([...groupByDate(inWeek([event])).keys()]).toEqual(['2026-09-21'])
  })

  it('houdt een hele-dag-event op zijn eigen dag', () => {
    const event = makeEvent({
      id: 'vrij',
      allDay: true,
      start: '2026-09-23T00:00',
      end: '2026-09-23T23:59',
    })

    expect([...groupByDate(inWeek([event])).keys()]).toEqual(['2026-09-23'])
  })

  it('houdt de sleutels chronologisch, ook bij ongesorteerde invoer', () => {
    const events = [
      makeEvent({ id: 'a', title: 'Alfa', start: '2026-09-21T09:00', end: '2026-09-21T10:00' }),
      makeEvent({ id: 'b', title: 'Beta', start: '2026-09-23T09:00', end: '2026-09-25T10:00' }),
      makeEvent({ id: 'c', title: 'Gamma', start: '2026-09-26T09:00', end: '2026-09-26T10:00' }),
    ]

    const grouped = groupByDate([...inWeek(events)].reverse())

    expect([...grouped.keys()]).toEqual([
      '2026-09-21',
      '2026-09-23',
      '2026-09-24',
      '2026-09-25',
      '2026-09-26',
    ])
  })

  it('sorteert binnen een dag op starttijd, met doorlopende events vooraan', () => {
    const doorlopend = makeEvent({
      id: 'doorlopend',
      title: 'Doorlopend',
      start: '2026-09-21T22:00',
      end: '2026-09-22T12:00',
    })
    const ochtend = makeEvent({
      id: 'ochtend',
      title: 'Ochtend',
      start: '2026-09-22T09:00',
      end: '2026-09-22T10:00',
    })

    const grouped = groupByDate(inWeek([ochtend, doorlopend]))
    const tuesday = grouped.get('2026-09-22') ?? []

    expect(tuesday.map((o) => o.event.title)).toEqual(['Doorlopend', 'Ochtend'])
  })
})

describe('layoutDayColumns', () => {
  function layout(events: CalendarEvent[]): Array<[string, number, number]> {
    return layoutDayColumns(onDay(events)).map((slot) => [
      slot.occurrence.event.title,
      slot.column,
      slot.columns,
    ])
  }

  it('geeft een lege lijst bij lege invoer', () => {
    expect(layoutDayColumns([])).toEqual([])
  })

  it('geeft een los event kolom 0 van 1', () => {
    expect(
      layout([makeEvent({ id: 'een', title: 'Een', start: '2026-09-21T09:00', end: '2026-09-21T10:00' })]),
    ).toEqual([['Een', 0, 1]])
  })

  it('verdeelt drie overlappende afspraken over drie kolommen en geeft het losse blok erna weer kolom 0 van 1', () => {
    const result = layout([
      makeEvent({ id: 'a', title: 'Standup', start: '2026-09-21T10:00', end: '2026-09-21T11:00' }),
      makeEvent({ id: 'b', title: 'Review', start: '2026-09-21T10:30', end: '2026-09-21T11:30' }),
      makeEvent({ id: 'c', title: 'Demo', start: '2026-09-21T10:45', end: '2026-09-21T12:00' }),
      makeEvent({ id: 'd', title: 'Retro', start: '2026-09-21T12:30', end: '2026-09-21T13:30' }),
    ])

    expect(result).toEqual([
      ['Standup', 0, 3],
      ['Review', 1, 3],
      ['Demo', 2, 3],
      ['Retro', 0, 1],
    ])
  })

  it('laat aansluitende afspraken dezelfde kolom delen', () => {
    expect(
      layout([
        makeEvent({ id: 'a', title: 'Ochtend', start: '2026-09-21T09:00', end: '2026-09-21T10:00' }),
        makeEvent({ id: 'b', title: 'Middag', start: '2026-09-21T10:00', end: '2026-09-21T11:00' }),
      ]),
    ).toEqual([
      ['Ochtend', 0, 1],
      ['Middag', 0, 1],
    ])
  })

  it('hergebruikt een vrijgekomen kolom binnen hetzelfde cluster', () => {
    expect(
      layout([
        makeEvent({ id: 'a', title: 'Blok', start: '2026-09-21T09:00', end: '2026-09-21T12:00' }),
        makeEvent({ id: 'b', title: 'Kort', start: '2026-09-21T09:00', end: '2026-09-21T10:00' }),
        makeEvent({ id: 'c', title: 'Later', start: '2026-09-21T10:00', end: '2026-09-21T11:00' }),
      ]),
    ).toEqual([
      ['Blok', 0, 2],
      ['Kort', 1, 2],
      ['Later', 1, 2],
    ])
  })

  it('houdt transitief overlappende afspraken in hetzelfde cluster', () => {
    // 'Laatst' overlapt 'Eerst' niet en mag dus kolom 0 hergebruiken, maar zit
    // via 'Brug' wel in hetzelfde cluster en is dus even breed: 1 van 2.
    expect(
      layout([
        makeEvent({ id: 'a', title: 'Eerst', start: '2026-09-21T09:00', end: '2026-09-21T10:30' }),
        makeEvent({ id: 'b', title: 'Brug', start: '2026-09-21T10:00', end: '2026-09-21T11:30' }),
        makeEvent({ id: 'c', title: 'Laatst', start: '2026-09-21T11:00', end: '2026-09-21T12:00' }),
      ]),
    ).toEqual([
      ['Eerst', 0, 2],
      ['Brug', 1, 2],
      ['Laatst', 0, 2],
    ])
  })

  it('crasht niet op hele-dag-events en houdt ze buiten het kolomraster', () => {
    const result = layout([
      makeEvent({
        id: 'vrij',
        title: 'Vakantiedag',
        allDay: true,
        start: '2026-09-21T00:00',
        end: '2026-09-21T23:59',
      }),
      makeEvent({ id: 'sport', title: 'Sport', start: '2026-09-21T10:00', end: '2026-09-21T11:00' }),
      makeEvent({ id: 'eten', title: 'Lunch', start: '2026-09-21T10:30', end: '2026-09-21T11:30' }),
    ])

    expect(result).toEqual([
      ['Vakantiedag', 0, 1],
      ['Sport', 0, 2],
      ['Lunch', 1, 2],
    ])
  })

  it('is onafhankelijk van de volgorde van de invoer', () => {
    const events = [
      makeEvent({ id: 'a', title: 'Standup', start: '2026-09-21T10:00', end: '2026-09-21T11:00' }),
      makeEvent({ id: 'b', title: 'Review', start: '2026-09-21T10:30', end: '2026-09-21T11:30' }),
      makeEvent({ id: 'c', title: 'Retro', start: '2026-09-21T12:30', end: '2026-09-21T13:30' }),
    ]

    const forward = layoutDayColumns(onDay(events))
    const backward = layoutDayColumns([...onDay(events)].reverse())

    expect(backward.map((s) => [s.occurrence.key, s.column, s.columns])).toEqual(
      forward.map((s) => [s.occurrence.key, s.column, s.columns]),
    )
  })

  it('legt een meerdaags event dat de dag in doorloopt op de eerste kolom', () => {
    const result = layoutDayColumns(
      onDay(
        [
          makeEvent({
            id: 'nacht',
            title: 'Nachtdienst',
            start: '2026-09-20T22:00',
            end: '2026-09-21T06:00',
          }),
          makeEvent({ id: 'ochtend', title: 'Ochtend', start: '2026-09-21T09:00', end: '2026-09-21T10:00' }),
        ],
        '2026-09-21',
      ),
    )

    expect(result.map((s) => [s.occurrence.event.title, s.column, s.columns])).toEqual([
      ['Nachtdienst', 0, 1],
      ['Ochtend', 0, 1],
    ])
  })
})
