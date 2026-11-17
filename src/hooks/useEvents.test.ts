import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { CalendarEvent, CalendarState, Category, EventDraft } from '../types'
import { NO_RECURRENCE } from '../lib/recurrence'
import { STORAGE_KEY } from '../lib/storage'
import { useEvents } from './useEvents'

/* ------------------------------------------------------------------ *
 * Hulpjes
 * ------------------------------------------------------------------ */

const WERK: Category = { id: 'cat_werk', name: 'Werk', color: '#3b82f6' }
const PRIVE: Category = { id: 'cat_prive', name: 'Privé', color: '#10b981' }

/** Element op index, met een duidelijke fout in plaats van `undefined`. */
function itemAt<T>(items: readonly T[], index: number): T {
  const item = items[index]
  if (item === undefined) throw new Error(`Geen element op index ${index}`)
  return item
}

/**
 * Zet een bekende beginstaat in `localStorage`. Zonder dit zou `loadState()`
 * de demokalender opleveren en zouden de tellingen per dag verschillen.
 */
function seed(state: CalendarState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function readPersisted(): CalendarState {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === null) throw new Error('Er staat niets in localStorage')
  return JSON.parse(raw) as CalendarState
}

function draft(overrides: Partial<EventDraft> = {}): EventDraft {
  return {
    title: 'Teamoverleg',
    description: 'Voortgang doornemen.',
    location: 'Vergaderzaal Noord',
    allDay: false,
    start: '2026-09-21T09:00',
    end: '2026-09-21T10:00',
    categoryId: WERK.id,
    recurrence: NO_RECURRENCE,
    exceptions: [],
    ...overrides,
  }
}

function render() {
  return renderHook(() => useEvents())
}

beforeEach(() => {
  localStorage.clear()
  seed({ events: [], categories: [WERK, PRIVE] })
})

afterEach(() => {
  localStorage.clear()
})

/* ------------------------------------------------------------------ *
 * Evenementen
 * ------------------------------------------------------------------ */

describe('useEvents — evenementen', () => {
  it('leest de opgeslagen staat bij het opstarten', () => {
    const { result } = render()

    expect(result.current.events).toEqual([])
    expect(result.current.categories.map((category) => category.id)).toEqual([WERK.id, PRIVE.id])
    expect(result.current.canUndo).toBe(false)
  })

  it('voegt een evenement toe met een vers id en tijdstempels', () => {
    const { result } = render()

    let created: CalendarEvent | undefined = undefined
    act(() => {
      created = result.current.addEvent(draft({ title: 'Sprintreview' }))
    })

    const event = created as CalendarEvent | undefined
    if (event === undefined) throw new Error('addEvent gaf niets terug')

    expect(event.id).not.toBe('')
    expect(event.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(event.updatedAt).toBe(event.createdAt)

    expect(result.current.events).toHaveLength(1)
    const stored = itemAt(result.current.events, 0)
    expect(stored.id).toBe(event.id)
    expect(stored.title).toBe('Sprintreview')
    expect(result.current.canUndo).toBe(true)
  })

  it('geeft elk nieuw evenement een eigen id', () => {
    const { result } = render()

    act(() => {
      result.current.addEvent(draft({ title: 'Eerste' }))
    })
    act(() => {
      result.current.addEvent(draft({ title: 'Tweede' }))
    })

    const [first, second] = result.current.events
    expect(first?.id).toBeDefined()
    expect(second?.id).toBeDefined()
    expect(first?.id).not.toBe(second?.id)
  })

  it('schrijft elke mutatie weg naar localStorage', () => {
    const { result } = render()

    act(() => {
      result.current.addEvent(draft({ title: 'Tandarts' }))
    })

    const persisted = readPersisted()
    expect(persisted.events).toHaveLength(1)
    expect(itemAt(persisted.events, 0).title).toBe('Tandarts')
  })

  it('werkt een bestaand evenement bij en behoudt id en createdAt', () => {
    const { result } = render()

    let created: CalendarEvent | undefined = undefined
    act(() => {
      created = result.current.addEvent(draft())
    })
    const original = created as CalendarEvent | undefined
    if (original === undefined) throw new Error('addEvent gaf niets terug')

    act(() => {
      result.current.updateEvent(original.id, draft({ title: 'Teamoverleg (verzet)', start: '2026-09-21T11:00', end: '2026-09-21T12:00' }))
    })

    expect(result.current.events).toHaveLength(1)
    const updated = itemAt(result.current.events, 0)
    expect(updated.id).toBe(original.id)
    expect(updated.createdAt).toBe(original.createdAt)
    expect(updated.title).toBe('Teamoverleg (verzet)')
    expect(updated.start).toBe('2026-09-21T11:00')
    expect(updated.updatedAt >= original.updatedAt).toBe(true)
  })

  it('negeert een bijwerking van een onbekend id', () => {
    const { result } = render()

    act(() => {
      result.current.updateEvent('bestaat-niet', draft())
    })

    expect(result.current.events).toEqual([])
    expect(result.current.canUndo).toBe(false)
  })

  it('verwijdert een evenement', () => {
    const { result } = render()

    let created: CalendarEvent | undefined = undefined
    act(() => {
      result.current.addEvent(draft({ title: 'Blijft staan' }))
    })
    act(() => {
      created = result.current.addEvent(draft({ title: 'Gaat weg' }))
    })
    const doomed = created as CalendarEvent | undefined
    if (doomed === undefined) throw new Error('addEvent gaf niets terug')

    act(() => {
      result.current.deleteEvent(doomed.id)
    })

    expect(result.current.events.map((event) => event.title)).toEqual(['Blijft staan'])
    expect(readPersisted().events).toHaveLength(1)
  })
})

/* ------------------------------------------------------------------ *
 * Losse verschijningen
 * ------------------------------------------------------------------ */

describe('useEvents — deleteOccurrence', () => {
  it('voegt de datum toe als uitzondering', () => {
    const { result } = render()

    let created: CalendarEvent | undefined = undefined
    act(() => {
      created = result.current.addEvent(
        draft({ title: 'Wekelijks overleg', recurrence: { freq: 'weekly', interval: 1, end: { kind: 'never' } } }),
      )
    })
    const series = created as CalendarEvent | undefined
    if (series === undefined) throw new Error('addEvent gaf niets terug')

    act(() => {
      result.current.deleteOccurrence(series.id, '2026-09-28')
    })

    expect(itemAt(result.current.events, 0).exceptions).toEqual(['2026-09-28'])
  })

  it('maakt geen duplicaat als dezelfde datum twee keer wordt geschrapt', () => {
    const { result } = render()

    let created: CalendarEvent | undefined = undefined
    act(() => {
      created = result.current.addEvent(
        draft({ title: 'Wekelijks overleg', recurrence: { freq: 'weekly', interval: 1, end: { kind: 'never' } } }),
      )
    })
    const series = created as CalendarEvent | undefined
    if (series === undefined) throw new Error('addEvent gaf niets terug')

    act(() => {
      result.current.deleteOccurrence(series.id, '2026-09-28')
    })
    act(() => {
      result.current.deleteOccurrence(series.id, '2026-10-05')
    })
    act(() => {
      result.current.deleteOccurrence(series.id, '2026-09-28')
    })

    expect(itemAt(result.current.events, 0).exceptions).toEqual(['2026-09-28', '2026-10-05'])
  })
})

/* ------------------------------------------------------------------ *
 * Categorieën
 * ------------------------------------------------------------------ */

describe('useEvents — categorieën', () => {
  it('voegt een categorie toe en werkt hem bij', () => {
    const { result } = render()

    let created: Category | undefined = undefined
    act(() => {
      created = result.current.addCategory('Sport', '#ef4444')
    })
    const category = created as Category | undefined
    if (category === undefined) throw new Error('addCategory gaf niets terug')

    expect(result.current.categories).toHaveLength(3)
    expect(itemAt(result.current.categories, 2).name).toBe('Sport')

    act(() => {
      result.current.updateCategory(category.id, { name: 'Sport & spel' })
    })

    const updated = itemAt(result.current.categories, 2)
    expect(updated.name).toBe('Sport & spel')
    expect(updated.color).toBe('#ef4444')
  })

  it('laat evenementen van een verwijderde categorie terugvallen op de eerste resterende', () => {
    const { result } = render()

    act(() => {
      result.current.addEvent(draft({ title: 'Sportschool', categoryId: PRIVE.id }))
    })
    act(() => {
      result.current.deleteCategory(PRIVE.id)
    })

    expect(result.current.categories.map((category) => category.id)).toEqual([WERK.id])
    expect(itemAt(result.current.events, 0).categoryId).toBe(WERK.id)
    expect(itemAt(readPersisted().events, 0).categoryId).toBe(WERK.id)
  })

  it('weigert de laatste categorie te verwijderen', () => {
    seed({ events: [], categories: [WERK] })
    const { result } = render()

    act(() => {
      result.current.deleteCategory(WERK.id)
    })

    expect(result.current.categories).toEqual([WERK])
    expect(result.current.canUndo).toBe(false)
  })
})

/* ------------------------------------------------------------------ *
 * Importeren en ongedaan maken
 * ------------------------------------------------------------------ */

describe('useEvents — replaceAll en undo', () => {
  it('vervangt de hele staat bij een import', () => {
    const { result } = render()

    act(() => {
      result.current.addEvent(draft({ title: 'Wordt vervangen' }))
    })

    const imported: CalendarState = {
      events: [
        {
          id: 'evt_import',
          title: 'Geïmporteerd',
          description: '',
          location: '',
          allDay: true,
          start: '2026-12-25T00:00',
          end: '2026-12-25T23:59',
          categoryId: WERK.id,
          recurrence: NO_RECURRENCE,
          exceptions: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      categories: [WERK],
    }

    act(() => {
      result.current.replaceAll(imported)
    })

    expect(result.current.events.map((event) => event.title)).toEqual(['Geïmporteerd'])
    expect(result.current.categories).toEqual([WERK])
  })

  it('zet een import die niets verandert niet op de undo-stapel', () => {
    const { result } = render()

    act(() => {
      result.current.addEvent(draft({ title: 'Blijft staan' }))
    })

    // Alles ongedaan maken tot er niets meer op de stapel staat.
    while (result.current.canUndo) {
      act(() => {
        result.current.undo()
      })
    }
    expect(result.current.canUndo).toBe(false)

    const before = result.current.events

    // Precies wat App doet bij een .ics-bestand zonder bruikbare VEVENTs:
    // een nieuwe array met exact dezelfde elementen.
    act(() => {
      result.current.replaceAll({
        events: [...result.current.events],
        categories: [...result.current.categories],
      })
    })

    expect(result.current.events).toBe(before)
    expect(result.current.canUndo).toBe(false)
  })

  it('draait meerdere mutaties stap voor stap terug', () => {
    const { result } = render()

    expect(result.current.canUndo).toBe(false)

    let second: CalendarEvent | undefined = undefined
    act(() => {
      result.current.addEvent(draft({ title: 'Eerste' }))
    })
    act(() => {
      second = result.current.addEvent(draft({ title: 'Tweede' }))
    })
    const removable = second as CalendarEvent | undefined
    if (removable === undefined) throw new Error('addEvent gaf niets terug')

    act(() => {
      result.current.deleteEvent(removable.id)
    })

    expect(result.current.events.map((event) => event.title)).toEqual(['Eerste'])
    expect(result.current.canUndo).toBe(true)

    act(() => {
      result.current.undo()
    })
    expect(result.current.events.map((event) => event.title)).toEqual(['Eerste', 'Tweede'])

    act(() => {
      result.current.undo()
    })
    expect(result.current.events.map((event) => event.title)).toEqual(['Eerste'])

    act(() => {
      result.current.undo()
    })
    expect(result.current.events).toEqual([])
    expect(result.current.canUndo).toBe(false)

    // De herstelde staat wordt ook weer bewaard.
    expect(readPersisted().events).toEqual([])
  })

  it('doet niets wanneer er niets terug te draaien valt', () => {
    const { result } = render()

    act(() => {
      result.current.undo()
    })

    expect(result.current.events).toEqual([])
    expect(result.current.canUndo).toBe(false)
  })

  it('bewaart hoogstens 25 stappen', () => {
    const { result } = render()

    for (let index = 0; index < 30; index += 1) {
      act(() => {
        result.current.addEvent(draft({ title: `Afspraak ${index + 1}` }))
      })
    }
    expect(result.current.events).toHaveLength(30)

    for (let index = 0; index < 25; index += 1) {
      act(() => {
        result.current.undo()
      })
    }

    expect(result.current.events).toHaveLength(5)
    expect(result.current.canUndo).toBe(false)
  })
})
