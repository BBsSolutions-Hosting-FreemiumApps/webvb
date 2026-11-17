import { describe, expect, it } from 'vitest'

import type { CalendarEvent, LocalDate, LocalDateTime, Recurrence } from '../types'
import { NO_RECURRENCE, describeRecurrence, expandOccurrences, isRecurring } from './recurrence'

/* ------------------------------------------------------------------ *
 * Hulpjes
 * ------------------------------------------------------------------ */

/** Lokale datum bouwen zonder afhankelijk te zijn van date.ts. */
function d(
  year: number,
  month: number,
  day: number,
  hours = 0,
  minutes = 0,
  seconds = 0,
  ms = 0,
): Date {
  return new Date(year, month, day, hours, minutes, seconds, ms)
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

/** 'YYYY-MM-DD HH:mm' — leesbaar in faalmeldingen. */
function fmt(date: Date): string {
  return (
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    ` ${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

function fmtAll(dates: Date[]): string[] {
  return dates.map(fmt)
}

let seq = 0

function makeEvent(
  start: LocalDateTime,
  recurrence: Recurrence,
  exceptions: LocalDate[] = [],
): CalendarEvent {
  seq += 1
  return {
    id: `evt-${seq}`,
    title: 'Testevenement',
    description: '',
    location: '',
    allDay: false,
    start,
    end: start,
    categoryId: 'cat-werk',
    recurrence,
    exceptions,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

const NEVER = { kind: 'never' } as const

/* ------------------------------------------------------------------ *
 * Basis
 * ------------------------------------------------------------------ */

describe('NO_RECURRENCE en isRecurring', () => {
  it('NO_RECURRENCE is een eenmalige herhaling met interval 1', () => {
    expect(NO_RECURRENCE).toEqual({ freq: 'none', interval: 1, end: { kind: 'never' } })
  })

  it('isRecurring is alleen waar als freq niet none is', () => {
    expect(isRecurring(NO_RECURRENCE)).toBe(false)
    expect(isRecurring({ freq: 'daily', interval: 1, end: NEVER })).toBe(true)
    expect(isRecurring({ freq: 'weekly', interval: 1, byWeekday: [1], end: NEVER })).toBe(true)
    expect(isRecurring({ freq: 'monthly', interval: 1, end: NEVER })).toBe(true)
    expect(isRecurring({ freq: 'yearly', interval: 1, end: NEVER })).toBe(true)
  })
})

describe("expandOccurrences — freq 'none'", () => {
  it('levert hooguit de startdatum zelf', () => {
    const event = makeEvent('2026-09-20T09:30', NO_RECURRENCE)
    const result = expandOccurrences(event, d(2026, 8, 1), d(2026, 8, 30, 23, 59, 59, 999))
    expect(fmtAll(result)).toEqual(['2026-09-20 09:30'])
  })

  it('levert niets als de start buiten het venster valt', () => {
    const event = makeEvent('2026-09-20T09:30', NO_RECURRENCE)
    expect(expandOccurrences(event, d(2026, 9, 1), d(2026, 9, 31, 23, 59))).toEqual([])
    expect(expandOccurrences(event, d(2026, 7, 1), d(2026, 7, 31, 23, 59))).toEqual([])
  })

  it('respecteert een exception op de enige datum', () => {
    const event = makeEvent('2026-09-20T09:30', NO_RECURRENCE, ['2026-09-20'])
    expect(expandOccurrences(event, d(2026, 8, 1), d(2026, 8, 30, 23, 59))).toEqual([])
  })

  it('neemt de randen van het venster inclusief mee', () => {
    const event = makeEvent('2026-09-20T09:30', NO_RECURRENCE)
    expect(expandOccurrences(event, d(2026, 8, 20, 9, 30), d(2026, 8, 20, 9, 30))).toHaveLength(1)
    expect(expandOccurrences(event, d(2026, 8, 20, 9, 31), d(2026, 8, 30))).toHaveLength(0)
  })

  it('geeft een leeg resultaat als to vóór from ligt', () => {
    const event = makeEvent('2026-09-20T09:30', NO_RECURRENCE)
    expect(expandOccurrences(event, d(2026, 8, 30), d(2026, 8, 1))).toEqual([])
  })
})

/* ------------------------------------------------------------------ *
 * Dagelijks
 * ------------------------------------------------------------------ */

describe("expandOccurrences — freq 'daily'", () => {
  it('loopt per dag en behoudt de tijd van de dag', () => {
    const event = makeEvent('2026-03-01T09:15', { freq: 'daily', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 4, 23, 59))
    expect(fmtAll(result)).toEqual([
      '2026-03-01 09:15',
      '2026-03-02 09:15',
      '2026-03-03 09:15',
      '2026-03-04 09:15',
    ])
  })

  it('respecteert het interval', () => {
    const event = makeEvent('2026-03-01T09:15', { freq: 'daily', interval: 3, end: NEVER })
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 12, 23, 59))
    expect(fmtAll(result)).toEqual([
      '2026-03-01 09:15',
      '2026-03-04 09:15',
      '2026-03-07 09:15',
      '2026-03-10 09:15',
    ])
  })

  it('behandelt interval 0 en negatieve intervallen als 1', () => {
    const zero = makeEvent('2026-03-01T09:15', { freq: 'daily', interval: 0, end: NEVER })
    const negative = makeEvent('2026-03-01T09:15', { freq: 'daily', interval: -4, end: NEVER })
    const window = [d(2026, 2, 1), d(2026, 2, 3, 23, 59)] as const
    expect(fmtAll(expandOccurrences(zero, window[0], window[1]))).toEqual([
      '2026-03-01 09:15',
      '2026-03-02 09:15',
      '2026-03-03 09:15',
    ])
    expect(fmtAll(expandOccurrences(negative, window[0], window[1]))).toHaveLength(3)
  })

  it('slaat verschijningen vóór from over', () => {
    const event = makeEvent('2026-03-01T09:15', { freq: 'daily', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 2, 10), d(2026, 2, 12, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-03-10 09:15', '2026-03-11 09:15', '2026-03-12 09:15'])
  })
})

/* ------------------------------------------------------------------ *
 * Einde van de reeks
 * ------------------------------------------------------------------ */

describe('expandOccurrences — einde van de reeks', () => {
  it("'count' telt de start als nummer 1", () => {
    const event = makeEvent('2026-03-01T09:15', {
      freq: 'daily',
      interval: 1,
      end: { kind: 'count', count: 3 },
    })
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-03-01 09:15', '2026-03-02 09:15', '2026-03-03 09:15'])
  })

  it("'count' telt verschijningen vóór from gewoon mee", () => {
    const event = makeEvent('2026-03-01T09:15', {
      freq: 'daily',
      interval: 1,
      end: { kind: 'count', count: 3 },
    })
    const result = expandOccurrences(event, d(2026, 2, 3), d(2026, 2, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-03-03 09:15'])
  })

  it("'count' is opgebruikt als het venster erna begint", () => {
    const event = makeEvent('2026-03-01T09:15', {
      freq: 'daily',
      interval: 1,
      end: { kind: 'count', count: 3 },
    })
    expect(expandOccurrences(event, d(2026, 2, 4), d(2026, 2, 31, 23, 59))).toEqual([])
  })

  it("'count' telt exceptions mee als verbruikte plek", () => {
    const event = makeEvent(
      '2026-03-01T09:15',
      { freq: 'daily', interval: 1, end: { kind: 'count', count: 5 } },
      ['2026-03-02', '2026-03-04'],
    )
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-03-01 09:15', '2026-03-03 09:15', '2026-03-05 09:15'])
  })

  it("'count' met alle verschijningen als exception levert niets op", () => {
    const event = makeEvent(
      '2026-03-01T09:15',
      { freq: 'daily', interval: 1, end: { kind: 'count', count: 2 } },
      ['2026-03-01', '2026-03-02'],
    )
    expect(expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 31, 23, 59))).toEqual([])
  })

  it("'count' van 0 of negatief levert niets op", () => {
    const zero = makeEvent('2026-03-01T09:15', {
      freq: 'daily',
      interval: 1,
      end: { kind: 'count', count: 0 },
    })
    const negative = makeEvent('2026-03-01T09:15', {
      freq: 'daily',
      interval: 1,
      end: { kind: 'count', count: -3 },
    })
    expect(expandOccurrences(zero, d(2026, 2, 1), d(2026, 2, 31))).toEqual([])
    expect(expandOccurrences(negative, d(2026, 2, 1), d(2026, 2, 31))).toEqual([])
  })

  it("'until' loopt tot en met de hele einddag", () => {
    const event = makeEvent('2026-03-02T23:45', {
      freq: 'weekly',
      interval: 1,
      end: { kind: 'until', until: '2026-03-16' },
    })
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-03-02 23:45', '2026-03-09 23:45', '2026-03-16 23:45'])
  })

  it("'until' sluit de dag erna uit", () => {
    const event = makeEvent('2026-03-01T00:00', {
      freq: 'daily',
      interval: 1,
      end: { kind: 'until', until: '2026-03-03' },
    })
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-03-01 00:00', '2026-03-02 00:00', '2026-03-03 00:00'])
  })

  it("'until' vóór de start levert niets op", () => {
    const event = makeEvent('2026-03-10T09:00', {
      freq: 'daily',
      interval: 1,
      end: { kind: 'until', until: '2026-03-01' },
    })
    expect(expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 31, 23, 59))).toEqual([])
  })
})

/* ------------------------------------------------------------------ *
 * Wekelijks
 * ------------------------------------------------------------------ */

describe("expandOccurrences — freq 'weekly'", () => {
  it('gebruikt de weekdag van de start als byWeekday leeg is', () => {
    const undefinedDays = makeEvent('2026-01-07T09:00', { freq: 'weekly', interval: 1, end: NEVER })
    const emptyDays = makeEvent('2026-01-07T09:00', {
      freq: 'weekly',
      interval: 1,
      byWeekday: [],
      end: NEVER,
    })
    const expected = [
      '2026-01-07 09:00',
      '2026-01-14 09:00',
      '2026-01-21 09:00',
      '2026-01-28 09:00',
    ]
    expect(fmtAll(expandOccurrences(undefinedDays, d(2026, 0, 1), d(2026, 0, 31, 23, 59)))).toEqual(
      expected,
    )
    expect(fmtAll(expandOccurrences(emptyDays, d(2026, 0, 1), d(2026, 0, 31, 23, 59)))).toEqual(
      expected,
    )
  })

  it('valt op meerdere weekdagen binnen dezelfde week', () => {
    // 2026-01-07 is een woensdag; 0 = zondag ... 6 = zaterdag.
    const event = makeEvent('2026-01-07T09:00', {
      freq: 'weekly',
      interval: 1,
      byWeekday: [1, 3],
      end: NEVER,
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 0, 21, 23, 59))
    expect(fmtAll(result)).toEqual([
      '2026-01-07 09:00',
      '2026-01-12 09:00',
      '2026-01-14 09:00',
      '2026-01-19 09:00',
      '2026-01-21 09:00',
    ])
  })

  it('slaat weekdagen vóór de start in de eerste week over', () => {
    const event = makeEvent('2026-01-07T09:00', {
      freq: 'weekly',
      interval: 1,
      byWeekday: [1, 3],
      end: NEVER,
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 0, 8, 23, 59))
    // maandag 5 januari ligt vóór de start en telt dus niet mee
    expect(fmtAll(result)).toEqual(['2026-01-07 09:00'])
  })

  it('telt de overgeslagen eerste weekdagen ook niet mee voor count', () => {
    const event = makeEvent('2026-01-07T09:00', {
      freq: 'weekly',
      interval: 1,
      byWeekday: [1, 3],
      end: { kind: 'count', count: 4 },
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 1, 28, 23, 59))
    expect(fmtAll(result)).toEqual([
      '2026-01-07 09:00',
      '2026-01-12 09:00',
      '2026-01-14 09:00',
      '2026-01-19 09:00',
    ])
  })

  it('telt elke intervalperiode als een week die op maandag begint', () => {
    const event = makeEvent('2026-01-07T09:00', {
      freq: 'weekly',
      interval: 2,
      byWeekday: [1, 3],
      end: NEVER,
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 1, 28, 23, 59))
    expect(fmtAll(result)).toEqual([
      '2026-01-07 09:00',
      '2026-01-19 09:00',
      '2026-01-21 09:00',
      '2026-02-02 09:00',
      '2026-02-04 09:00',
      '2026-02-16 09:00',
      '2026-02-18 09:00',
    ])
  })

  it('behandelt zondag (0) als de laatste dag van de maandagweek', () => {
    const event = makeEvent('2026-01-07T09:00', {
      freq: 'weekly',
      interval: 1,
      byWeekday: [0],
      end: NEVER,
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 0, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-01-11 09:00', '2026-01-18 09:00', '2026-01-25 09:00'])
  })

  it('ontdubbelt en sorteert byWeekday en negeert onzinwaarden', () => {
    const event = makeEvent('2026-01-07T09:00', {
      freq: 'weekly',
      interval: 1,
      byWeekday: [3, 1, 3, 9, -2, 1],
      end: NEVER,
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 0, 14, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-01-07 09:00', '2026-01-12 09:00', '2026-01-14 09:00'])
  })

  it('levert dezelfde reeks op voor een smal venster als voor een breed venster', () => {
    const event = makeEvent('2026-01-05T08:00', {
      freq: 'weekly',
      interval: 3,
      byWeekday: [1, 4, 6],
      end: NEVER,
    })
    const wide = expandOccurrences(event, d(2026, 0, 1), d(2026, 11, 31, 23, 59, 59, 999))
    const narrow = expandOccurrences(event, d(2026, 5, 1), d(2026, 7, 31, 23, 59, 59, 999))
    const slice = wide.filter(
      (x) =>
        x.getTime() >= d(2026, 5, 1).getTime() &&
        x.getTime() <= d(2026, 7, 31, 23, 59, 59, 999).getTime(),
    )
    expect(narrow.length).toBeGreaterThan(0)
    expect(fmtAll(narrow)).toEqual(fmtAll(slice))
  })
})

/* ------------------------------------------------------------------ *
 * Maandelijks
 * ------------------------------------------------------------------ */

describe("expandOccurrences — freq 'monthly'", () => {
  it('slaat maanden zonder dag 31 over in plaats van te klemmen', () => {
    const event = makeEvent('2026-01-31T10:30', { freq: 'monthly', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 11, 31, 23, 59, 59, 999))
    expect(fmtAll(result)).toEqual([
      '2026-01-31 10:30',
      '2026-03-31 10:30',
      '2026-05-31 10:30',
      '2026-07-31 10:30',
      '2026-08-31 10:30',
      '2026-10-31 10:30',
      '2026-12-31 10:30',
    ])
  })

  it('laat overgeslagen maanden geen count verbruiken', () => {
    const event = makeEvent('2026-01-31T10:30', {
      freq: 'monthly',
      interval: 1,
      end: { kind: 'count', count: 3 },
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2027, 11, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-01-31 10:30', '2026-03-31 10:30', '2026-05-31 10:30'])
  })

  it('slaat februari over op dag 30 maar niet op dag 28', () => {
    const day30 = makeEvent('2026-01-30T12:00', { freq: 'monthly', interval: 1, end: NEVER })
    const day28 = makeEvent('2026-01-28T12:00', { freq: 'monthly', interval: 1, end: NEVER })
    expect(fmtAll(expandOccurrences(day30, d(2026, 1, 1), d(2026, 2, 31, 23, 59)))).toEqual([
      '2026-03-30 12:00',
    ])
    expect(fmtAll(expandOccurrences(day28, d(2026, 1, 1), d(2026, 2, 31, 23, 59)))).toEqual([
      '2026-02-28 12:00',
      '2026-03-28 12:00',
    ])
  })

  it('kent dag 29 wel in februari van een schrikkeljaar', () => {
    const event = makeEvent('2028-01-29T12:00', { freq: 'monthly', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2028, 1, 1), d(2028, 1, 29, 23, 59))
    expect(fmtAll(result)).toEqual(['2028-02-29 12:00'])
  })

  it('respecteert het maandinterval', () => {
    const event = makeEvent('2026-01-15T08:00', { freq: 'monthly', interval: 3, end: NEVER })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 11, 31, 23, 59))
    expect(fmtAll(result)).toEqual([
      '2026-01-15 08:00',
      '2026-04-15 08:00',
      '2026-07-15 08:00',
      '2026-10-15 08:00',
    ])
  })

  it('loopt correct over de jaargrens', () => {
    const event = makeEvent('2026-11-15T08:00', { freq: 'monthly', interval: 2, end: NEVER })
    const result = expandOccurrences(event, d(2026, 10, 1), d(2027, 4, 1, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-11-15 08:00', '2027-01-15 08:00', '2027-03-15 08:00'])
  })

  it('levert voor een smal venster dezelfde data als voor een breed venster', () => {
    const event = makeEvent('2020-01-31T07:00', { freq: 'monthly', interval: 1, end: NEVER })
    const wide = expandOccurrences(event, d(2020, 0, 1), d(2026, 11, 31, 23, 59, 59, 999))
    const narrow = expandOccurrences(event, d(2026, 0, 1), d(2026, 11, 31, 23, 59, 59, 999))
    const slice = wide.filter((x) => x.getTime() >= d(2026, 0, 1).getTime())
    expect(narrow.length).toBeGreaterThan(0)
    expect(fmtAll(narrow)).toEqual(fmtAll(slice))
  })
})

/* ------------------------------------------------------------------ *
 * Jaarlijks
 * ------------------------------------------------------------------ */

describe("expandOccurrences — freq 'yearly'", () => {
  it('geeft 29 februari alleen in schrikkeljaren', () => {
    const event = makeEvent('2024-02-29T12:00', { freq: 'yearly', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2024, 0, 1), d(2041, 0, 1))
    expect(fmtAll(result)).toEqual([
      '2024-02-29 12:00',
      '2028-02-29 12:00',
      '2032-02-29 12:00',
      '2036-02-29 12:00',
      '2040-02-29 12:00',
    ])
  })

  it('slaat eeuwjaren zonder schrikkeldag over', () => {
    const event = makeEvent('2096-02-29T12:00', { freq: 'yearly', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2096, 0, 1), d(2110, 11, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2096-02-29 12:00', '2104-02-29 12:00', '2108-02-29 12:00'])
  })

  it('combineert 29 februari met een interval groter dan 1', () => {
    const event = makeEvent('2024-02-29T12:00', { freq: 'yearly', interval: 2, end: NEVER })
    const result = expandOccurrences(event, d(2024, 0, 1), d(2035, 11, 31, 23, 59))
    expect(fmtAll(result)).toEqual(['2024-02-29 12:00', '2028-02-29 12:00', '2032-02-29 12:00'])
  })

  it('werkt voor een gewone verjaardag', () => {
    const event = makeEvent('2020-09-20T00:00', { freq: 'yearly', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2028, 11, 31, 23, 59))
    expect(fmtAll(result)).toEqual([
      '2026-09-20 00:00',
      '2027-09-20 00:00',
      '2028-09-20 00:00',
    ])
  })
})

/* ------------------------------------------------------------------ *
 * Grenzen en robuustheid
 * ------------------------------------------------------------------ */

describe('expandOccurrences — grenzen en robuustheid', () => {
  it('geeft nooit meer dan 1000 verschijningen terug', () => {
    const event = makeEvent('2026-01-01T09:00', { freq: 'daily', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2036, 0, 1))
    expect(result).toHaveLength(1000)
    expect(fmt(result[0] as Date)).toBe('2026-01-01 09:00')
    expect(fmt(result[999] as Date)).toBe(fmt(d(2026, 0, 1000, 9, 0)))
  })

  it('houdt de 1000-grens ook aan bij een start ver in het verleden', () => {
    const event = makeEvent('1900-01-01T07:15', { freq: 'daily', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2036, 0, 1))
    expect(result).toHaveLength(1000)
    expect(fmt(result[0] as Date)).toBe('2026-01-01 07:15')
  })

  it('spoelt een start ver in het verleden snel door naar het venster', () => {
    const event = makeEvent('1900-01-01T07:15', { freq: 'daily', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 8, 1), d(2026, 8, 10, 23, 59))
    expect(result).toHaveLength(10)
    expect(fmt(result[0] as Date)).toBe('2026-09-01 07:15')
    expect(fmt(result[9] as Date)).toBe('2026-09-10 07:15')
  })

  it('houdt count correct bij een start ver vóór het venster', () => {
    const event = makeEvent('2020-01-01T09:00', {
      freq: 'daily',
      interval: 5,
      end: { kind: 'count', count: 500 },
    })
    const wide = expandOccurrences(event, d(2020, 0, 1), d(2030, 0, 1))
    expect(wide).toHaveLength(500)

    const narrow = expandOccurrences(event, d(2026, 0, 1), d(2026, 11, 31, 23, 59, 59, 999))
    const slice = wide.filter(
      (x) =>
        x.getTime() >= d(2026, 0, 1).getTime() &&
        x.getTime() <= d(2026, 11, 31, 23, 59, 59, 999).getTime(),
    )
    expect(narrow.length).toBeGreaterThan(0)
    expect(fmtAll(narrow)).toEqual(fmtAll(slice))
  })

  it('levert een oplopend gesorteerde lijst', () => {
    const event = makeEvent('2026-01-05T08:00', {
      freq: 'weekly',
      interval: 1,
      byWeekday: [6, 0, 3, 1],
      end: NEVER,
    })
    const result = expandOccurrences(event, d(2026, 0, 1), d(2026, 1, 28, 23, 59))
    const times = result.map((x) => x.getTime())
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })

  it('wijzigt het event niet en is herhaalbaar', () => {
    const event = makeEvent(
      '2026-01-31T10:30',
      { freq: 'monthly', interval: 1, end: { kind: 'count', count: 6 } },
      ['2026-03-31'],
    )
    const snapshot = JSON.stringify(event)
    const first = expandOccurrences(event, d(2026, 0, 1), d(2027, 11, 31, 23, 59))
    const second = expandOccurrences(event, d(2026, 0, 1), d(2027, 11, 31, 23, 59))
    expect(fmtAll(first)).toEqual(fmtAll(second))
    expect(JSON.stringify(event)).toBe(snapshot)
  })

  it('geeft losse Date-objecten terug', () => {
    const event = makeEvent('2026-03-01T09:15', { freq: 'daily', interval: 1, end: NEVER })
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 3, 23, 59))
    const first = result[0] as Date
    first.setFullYear(1999)
    const again = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 3, 23, 59))
    expect(fmt(again[0] as Date)).toBe('2026-03-01 09:15')
  })

  it('negeert exceptions die niet op een verschijning vallen', () => {
    const event = makeEvent(
      '2026-03-01T09:15',
      { freq: 'daily', interval: 2, end: NEVER },
      ['2026-03-02', '2026-03-05'],
    )
    const result = expandOccurrences(event, d(2026, 2, 1), d(2026, 2, 7, 23, 59))
    expect(fmtAll(result)).toEqual(['2026-03-01 09:15', '2026-03-03 09:15', '2026-03-07 09:15'])
  })
})

/* ------------------------------------------------------------------ *
 * describeRecurrence
 * ------------------------------------------------------------------ */

describe('describeRecurrence', () => {
  it('omschrijft een eenmalig event', () => {
    expect(describeRecurrence(NO_RECURRENCE)).toBe('Eenmalig')
  })

  it('omschrijft dagelijkse reeksen', () => {
    expect(describeRecurrence({ freq: 'daily', interval: 1, end: NEVER })).toBe('Elke dag')
    expect(describeRecurrence({ freq: 'daily', interval: 2, end: NEVER })).toBe('Om de 2 dagen')
    expect(describeRecurrence({ freq: 'daily', interval: 0, end: NEVER })).toBe('Elke dag')
  })

  it('omschrijft wekelijkse reeksen met weekdagen', () => {
    expect(
      describeRecurrence({ freq: 'weekly', interval: 1, byWeekday: [1, 3], end: NEVER }),
    ).toBe('Elke week op ma, wo')
    expect(
      describeRecurrence({ freq: 'weekly', interval: 2, byWeekday: [3, 1], end: NEVER }),
    ).toBe('Om de 2 weken op ma, wo')
    expect(describeRecurrence({ freq: 'weekly', interval: 1, byWeekday: [0], end: NEVER })).toBe(
      'Elke week op zo',
    )
    expect(describeRecurrence({ freq: 'weekly', interval: 1, byWeekday: [], end: NEVER })).toBe(
      'Elke week',
    )
    expect(describeRecurrence({ freq: 'weekly', interval: 1, end: NEVER })).toBe('Elke week')
  })

  it('omschrijft maandelijkse en jaarlijkse reeksen', () => {
    expect(describeRecurrence({ freq: 'monthly', interval: 1, end: NEVER })).toBe('Elke maand')
    expect(describeRecurrence({ freq: 'monthly', interval: 3, end: NEVER })).toBe('Om de 3 maanden')
    expect(describeRecurrence({ freq: 'yearly', interval: 1, end: NEVER })).toBe('Elk jaar')
    expect(describeRecurrence({ freq: 'yearly', interval: 2, end: NEVER })).toBe('Om de 2 jaar')
  })

  it('voegt de einddatum toe', () => {
    expect(
      describeRecurrence({
        freq: 'daily',
        interval: 1,
        end: { kind: 'until', until: '2026-12-31' },
      }),
    ).toBe('Elke dag — tot 31 december 2026')
    expect(
      describeRecurrence({
        freq: 'weekly',
        interval: 2,
        byWeekday: [1, 3],
        end: { kind: 'until', until: '2026-12-31' },
      }),
    ).toBe('Om de 2 weken op ma, wo — tot 31 december 2026')
  })

  it('voegt het aantal keren toe', () => {
    expect(
      describeRecurrence({ freq: 'daily', interval: 1, end: { kind: 'count', count: 10 } }),
    ).toBe('Elke dag — 10 keer')
    expect(
      describeRecurrence({
        freq: 'monthly',
        interval: 2,
        end: { kind: 'count', count: 1 },
      }),
    ).toBe('Om de 2 maanden — 1 keer')
  })

  it('laat de toevoeging weg bij een onbruikbaar einde', () => {
    expect(
      describeRecurrence({ freq: 'daily', interval: 1, end: { kind: 'count', count: 0 } }),
    ).toBe('Elke dag')
  })
})
