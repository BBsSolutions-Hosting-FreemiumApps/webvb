import {
  MONTH_LABELS,
  WEEKDAY_LABELS_LONG,
  WEEKDAY_LABELS_SHORT,
  addDays,
  addMinutes,
  addMonths,
  addWeeks,
  addYears,
  clampDate,
  differenceInCalendarDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  formatDayLong,
  formatDayShort,
  formatMonthYear,
  formatRangeHeading,
  formatTimeRange,
  isSameDay,
  isSameMonth,
  isToday,
  isWeekend,
  isoWeekNumber,
  monthGridDays,
  parseLocal,
  rangesOverlap,
  startOfDay,
  startOfMonth,
  startOfWeek,
  toLocalDate,
  toLocalDateTime,
  toTimeString,
  weekDays,
} from './date'

/** Korte notatie voor een lokale datum in tests. */
function d(iso: string): Date {
  return parseLocal(iso)
}

/** De Node-omgeving waarin Vitest draait; `@types/node` staat niet in `types`. */
const nodeEnv: Record<string, string | undefined> = (
  globalThis as unknown as { process: { env: Record<string, string | undefined> } }
).process.env

/** Zet tijdelijk een andere tijdzone (Node herleest `process.env.TZ`). */
function useTimeZone(tz: string): void {
  const original = nodeEnv.TZ
  beforeAll(() => {
    nodeEnv.TZ = tz
  })
  afterAll(() => {
    if (original === undefined) delete nodeEnv.TZ
    else nodeEnv.TZ = original
  })
}

describe('labels', () => {
  it('begint de week op maandag', () => {
    expect(WEEKDAY_LABELS_SHORT).toEqual(['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'])
    expect(WEEKDAY_LABELS_LONG[0]).toBe('maandag')
    expect(WEEKDAY_LABELS_LONG[6]).toBe('zondag')
    expect(WEEKDAY_LABELS_LONG).toHaveLength(7)
  })

  it('kent twaalf Nederlandse maandnamen', () => {
    expect(MONTH_LABELS).toHaveLength(12)
    expect(MONTH_LABELS[0]).toBe('januari')
    expect(MONTH_LABELS[2]).toBe('maart')
    expect(MONTH_LABELS[8]).toBe('september')
    expect(MONTH_LABELS[11]).toBe('december')
  })
})

describe('parseLocal', () => {
  it('leest een datum-only string als lokale middernacht', () => {
    const parsed = parseLocal('2026-09-20')
    expect(parsed.getFullYear()).toBe(2026)
    expect(parsed.getMonth()).toBe(8)
    expect(parsed.getDate()).toBe(20)
    expect(parsed.getHours()).toBe(0)
    expect(parsed.getMinutes()).toBe(0)
    expect(parsed.getSeconds()).toBe(0)
    expect(parsed.getMilliseconds()).toBe(0)
  })

  it('leest datum + tijd', () => {
    const parsed = parseLocal('2026-09-20T09:30')
    expect(parsed.getHours()).toBe(9)
    expect(parsed.getMinutes()).toBe(30)
    expect(parsed.getDate()).toBe(20)
  })

  it('accepteert optionele seconden', () => {
    const parsed = parseLocal('2026-09-20T09:30:45')
    expect(parsed.getSeconds()).toBe(45)
  })

  it('leest 29 februari in een schrikkeljaar', () => {
    const parsed = parseLocal('2024-02-29')
    expect(parsed.getMonth()).toBe(1)
    expect(parsed.getDate()).toBe(29)
  })

  it('weigert 29 februari in een gewoon jaar', () => {
    expect(Number.isNaN(parseLocal('2026-02-29').getTime())).toBe(true)
    expect(Number.isNaN(parseLocal('2100-02-29').getTime())).toBe(true)
  })

  it('weigert onmogelijke of onleesbare invoer', () => {
    for (const bad of ['', 'vandaag', '2026-13-01', '2026-00-10', '2026-04-31', '2026-09-20T24:00', '2026-09-20T10:61', '20-09-2026', '2026/09/20']) {
      expect(Number.isNaN(parseLocal(bad).getTime())).toBe(true)
    }
  })

  it('is het omgekeerde van toLocalDateTime', () => {
    const iso = '2026-03-08T17:45'
    expect(toLocalDateTime(parseLocal(iso))).toBe(iso)
  })
})

describe('toLocalDate / toLocalDateTime / toTimeString', () => {
  it('vult met nullen aan', () => {
    const early = new Date(2026, 0, 5, 7, 4)
    expect(toLocalDate(early)).toBe('2026-01-05')
    expect(toTimeString(early)).toBe('07:04')
    expect(toLocalDateTime(early)).toBe('2026-01-05T07:04')
  })

  it('laat seconden weg in de tijdstring', () => {
    expect(toTimeString(new Date(2026, 8, 20, 23, 59, 59, 999))).toBe('23:59')
  })
})

describe('startOfDay / endOfDay', () => {
  it('normaliseert naar middernacht en het laatste moment', () => {
    const middle = new Date(2026, 8, 20, 13, 37, 12, 500)
    expect(toLocalDateTime(startOfDay(middle))).toBe('2026-09-20T00:00')
    expect(startOfDay(middle).getMilliseconds()).toBe(0)

    const end = endOfDay(middle)
    expect(toLocalDateTime(end)).toBe('2026-09-20T23:59')
    expect(end.getSeconds()).toBe(59)
    expect(end.getMilliseconds()).toBe(999)
  })

  it('laat de oorspronkelijke datum ongemoeid', () => {
    const original = new Date(2026, 8, 20, 13, 0)
    startOfDay(original)
    endOfDay(original)
    expect(original.getHours()).toBe(13)
  })
})

describe('startOfWeek / endOfWeek', () => {
  it('geeft de maandag van een doordeweekse dag', () => {
    // woensdag 23 september 2026
    expect(toLocalDate(startOfWeek(d('2026-09-23')))).toBe('2026-09-21')
  })

  it('rekent zondag bij de VORIGE week (de klassieke val)', () => {
    // zondag 20 september 2026
    const sunday = d('2026-09-20')
    expect(sunday.getDay()).toBe(0)
    expect(toLocalDate(startOfWeek(sunday))).toBe('2026-09-14')
    expect(toLocalDate(endOfWeek(sunday))).toBe('2026-09-20')
  })

  it('is stabiel op maandag zelf', () => {
    const monday = d('2026-09-21')
    expect(monday.getDay()).toBe(1)
    expect(toLocalDate(startOfWeek(monday))).toBe('2026-09-21')
  })

  it('zet het begin op 00:00 en het eind op 23:59:59.999', () => {
    const start = startOfWeek(d('2026-09-23T14:00'))
    expect(toTimeString(start)).toBe('00:00')
    expect(start.getSeconds()).toBe(0)
    expect(start.getMilliseconds()).toBe(0)

    const end = endOfWeek(d('2026-09-23T14:00'))
    expect(toTimeString(end)).toBe('23:59')
    expect(end.getSeconds()).toBe(59)
    expect(end.getMilliseconds()).toBe(999)
  })

  it('overbrugt maand- en jaargrenzen', () => {
    expect(toLocalDate(startOfWeek(d('2026-10-01')))).toBe('2026-09-28')
    expect(toLocalDate(endOfWeek(d('2026-12-31')))).toBe('2027-01-03')
    expect(toLocalDate(startOfWeek(d('2027-01-01')))).toBe('2026-12-28')
  })

  it('omspant precies zeven dagen', () => {
    for (let i = 0; i < 14; i += 1) {
      const day = addDays(d('2026-02-22'), i)
      expect(differenceInCalendarDays(endOfWeek(day), startOfWeek(day))).toBe(6)
    }
  })
})

describe('startOfMonth / endOfMonth', () => {
  it('pakt de eerste en de laatste dag', () => {
    expect(toLocalDateTime(startOfMonth(d('2026-09-20T12:00')))).toBe('2026-09-01T00:00')
    expect(toLocalDateTime(endOfMonth(d('2026-09-20T12:00')))).toBe('2026-09-30T23:59')
  })

  it('kent de lengte van februari in schrikkeljaren', () => {
    expect(toLocalDate(endOfMonth(d('2024-02-10')))).toBe('2024-02-29')
    expect(toLocalDate(endOfMonth(d('2026-02-10')))).toBe('2026-02-28')
    expect(toLocalDate(endOfMonth(d('2000-02-10')))).toBe('2000-02-29')
    expect(toLocalDate(endOfMonth(d('2100-02-10')))).toBe('2100-02-28')
  })

  it('werkt op de jaargrens', () => {
    expect(toLocalDate(endOfMonth(d('2026-12-05')))).toBe('2026-12-31')
    expect(toLocalDate(startOfMonth(d('2026-01-31')))).toBe('2026-01-01')
  })
})

describe('addDays / addWeeks / addMinutes', () => {
  it('telt op en af', () => {
    expect(toLocalDate(addDays(d('2026-09-20'), 1))).toBe('2026-09-21')
    expect(toLocalDate(addDays(d('2026-09-20'), -1))).toBe('2026-09-19')
    expect(toLocalDate(addDays(d('2026-09-20'), 0))).toBe('2026-09-20')
  })

  it('rolt over maand- en jaargrenzen', () => {
    expect(toLocalDate(addDays(d('2026-09-30'), 1))).toBe('2026-10-01')
    expect(toLocalDate(addDays(d('2026-12-31'), 1))).toBe('2027-01-01')
    expect(toLocalDate(addDays(d('2027-01-01'), -1))).toBe('2026-12-31')
  })

  it('kent de schrikkeldag', () => {
    expect(toLocalDate(addDays(d('2024-02-28'), 1))).toBe('2024-02-29')
    expect(toLocalDate(addDays(d('2026-02-28'), 1))).toBe('2026-03-01')
    expect(differenceInCalendarDays(d('2025-01-01'), d('2024-01-01'))).toBe(366)
    expect(differenceInCalendarDays(d('2027-01-01'), d('2026-01-01'))).toBe(365)
  })

  it('behoudt de tijd van de dag', () => {
    expect(toLocalDateTime(addDays(d('2026-09-20T08:15'), 3))).toBe('2026-09-23T08:15')
  })

  it('telt weken van zeven dagen', () => {
    expect(toLocalDate(addWeeks(d('2026-09-20'), 2))).toBe('2026-10-04')
    expect(toLocalDate(addWeeks(d('2026-09-20'), -1))).toBe('2026-09-13')
  })

  it('telt minuten en rolt over het uur en de dag', () => {
    expect(toLocalDateTime(addMinutes(d('2026-09-20T09:45'), 30))).toBe('2026-09-20T10:15')
    expect(toLocalDateTime(addMinutes(d('2026-09-20T23:50'), 20))).toBe('2026-09-21T00:10')
    expect(toLocalDateTime(addMinutes(d('2026-09-20T00:10'), -20))).toBe('2026-09-19T23:50')
  })

  it('muteert de invoer niet', () => {
    const base = d('2026-09-20T10:00')
    addDays(base, 5)
    addMinutes(base, 90)
    addWeeks(base, 2)
    expect(toLocalDateTime(base)).toBe('2026-09-20T10:00')
  })
})

describe('addMonths', () => {
  it('klemt de dag naar het einde van de kortere maand', () => {
    expect(toLocalDate(addMonths(d('2026-01-31'), 1))).toBe('2026-02-28')
    expect(toLocalDate(addMonths(d('2024-01-31'), 1))).toBe('2024-02-29')
    expect(toLocalDate(addMonths(d('2026-03-31'), 1))).toBe('2026-04-30')
    expect(toLocalDate(addMonths(d('2026-08-31'), 1))).toBe('2026-09-30')
  })

  it('klemt ook bij terugtellen', () => {
    expect(toLocalDate(addMonths(d('2026-03-31'), -1))).toBe('2026-02-28')
    expect(toLocalDate(addMonths(d('2024-03-31'), -1))).toBe('2024-02-29')
  })

  it('klemt niet als de doelmaand lang genoeg is', () => {
    expect(toLocalDate(addMonths(d('2026-01-30'), 2))).toBe('2026-03-30')
    expect(toLocalDate(addMonths(d('2026-01-15'), 1))).toBe('2026-02-15')
  })

  it('rolt over de jaargrens, vooruit en achteruit', () => {
    expect(toLocalDate(addMonths(d('2026-12-15'), 1))).toBe('2027-01-15')
    expect(toLocalDate(addMonths(d('2026-01-15'), -1))).toBe('2025-12-15')
    expect(toLocalDate(addMonths(d('2026-09-20'), 15))).toBe('2027-12-20')
    expect(toLocalDate(addMonths(d('2026-09-20'), -15))).toBe('2025-06-20')
    expect(toLocalDate(addMonths(d('2026-09-20'), -24))).toBe('2024-09-20')
  })

  it('behoudt de tijd van de dag, ook bij klemming', () => {
    expect(toLocalDateTime(addMonths(d('2026-01-31T18:45'), 1))).toBe('2026-02-28T18:45')
  })

  it('is niet altijd omkeerbaar na klemming (gedocumenteerd gedrag)', () => {
    const clamped = addMonths(d('2026-01-31'), 1)
    expect(toLocalDate(addMonths(clamped, -1))).toBe('2026-01-28')
  })
})

describe('addYears', () => {
  it('klemt 29 februari naar 28 februari', () => {
    expect(toLocalDate(addYears(d('2024-02-29'), 1))).toBe('2025-02-28')
    expect(toLocalDate(addYears(d('2024-02-29'), -1))).toBe('2023-02-28')
  })

  it('houdt 29 februari heel als het doeljaar een schrikkeljaar is', () => {
    expect(toLocalDate(addYears(d('2024-02-29'), 4))).toBe('2028-02-29')
  })

  it('telt gewone datums gewoon door', () => {
    expect(toLocalDateTime(addYears(d('2026-09-20T09:00'), 2))).toBe('2028-09-20T09:00')
    expect(toLocalDate(addYears(d('2026-09-20'), -6))).toBe('2020-09-20')
  })
})

describe('isSameDay / isSameMonth / isWeekend', () => {
  it('vergelijkt kalenderdagen, niet tijdstippen', () => {
    expect(isSameDay(d('2026-09-20T00:00'), d('2026-09-20T23:59'))).toBe(true)
    expect(isSameDay(d('2026-09-20T23:59'), d('2026-09-21T00:00'))).toBe(false)
    expect(isSameDay(d('2026-09-20'), d('2025-09-20'))).toBe(false)
  })

  it('vergelijkt maand én jaar', () => {
    expect(isSameMonth(d('2026-09-01'), d('2026-09-30'))).toBe(true)
    expect(isSameMonth(d('2026-09-30'), d('2026-10-01'))).toBe(false)
    expect(isSameMonth(d('2026-09-20'), d('2025-09-20'))).toBe(false)
  })

  it('herkent zaterdag en zondag', () => {
    expect(isWeekend(d('2026-09-19'))).toBe(true)
    expect(isWeekend(d('2026-09-20'))).toBe(true)
    expect(isWeekend(d('2026-09-21'))).toBe(false)
    expect(isWeekend(d('2026-09-18'))).toBe(false)
  })
})

describe('isToday', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 8, 20, 12, 0, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('kijkt naar de kalenderdag, niet naar het tijdstip', () => {
    expect(isToday(d('2026-09-20T00:00'))).toBe(true)
    expect(isToday(d('2026-09-20T23:59'))).toBe(true)
    expect(isToday(d('2026-09-21T00:00'))).toBe(false)
    expect(isToday(d('2026-09-19T23:59'))).toBe(false)
    expect(isToday(d('2025-09-20T12:00'))).toBe(false)
  })
})

describe('differenceInCalendarDays', () => {
  it('telt hele kalenderdagen, ongeacht de kloktijd', () => {
    expect(differenceInCalendarDays(d('2026-09-21T00:01'), d('2026-09-20T23:59'))).toBe(1)
    expect(differenceInCalendarDays(d('2026-09-20T23:59'), d('2026-09-20T00:01'))).toBe(0)
  })

  it('is negatief als `a` eerder valt', () => {
    expect(differenceInCalendarDays(d('2026-09-20'), d('2026-09-27'))).toBe(-7)
  })

  it('telt over maand-, jaar- en schrikkelgrenzen', () => {
    expect(differenceInCalendarDays(d('2026-03-01'), d('2026-02-28'))).toBe(1)
    expect(differenceInCalendarDays(d('2024-03-01'), d('2024-02-28'))).toBe(2)
    expect(differenceInCalendarDays(d('2027-01-01'), d('2026-12-31'))).toBe(1)
  })
})

describe('clampDate', () => {
  const min = d('2026-09-01')
  const max = d('2026-09-30')

  it('klemt aan beide kanten', () => {
    expect(toLocalDate(clampDate(d('2026-08-15'), min, max))).toBe('2026-09-01')
    expect(toLocalDate(clampDate(d('2026-10-15'), min, max))).toBe('2026-09-30')
  })

  it('laat een waarde binnen het bereik ongemoeid', () => {
    expect(toLocalDateTime(clampDate(d('2026-09-15T08:30'), min, max))).toBe('2026-09-15T08:30')
  })

  it('accepteert de randen zelf', () => {
    expect(clampDate(min, min, max).getTime()).toBe(min.getTime())
    expect(clampDate(max, min, max).getTime()).toBe(max.getTime())
  })

  it('geeft altijd een nieuwe Date terug', () => {
    const inside = d('2026-09-15')
    expect(clampDate(inside, min, max)).not.toBe(inside)
    expect(clampDate(d('2026-01-01'), min, max)).not.toBe(min)
  })
})

describe('monthGridDays', () => {
  it('levert altijd precies 42 dagen', () => {
    expect(monthGridDays(d('2026-09-15'))).toHaveLength(42)
  })

  it('levert 42 dagen voor elke maand in een reeks van vier jaar', () => {
    let cursor = d('2024-01-01')
    for (let i = 0; i < 48; i += 1) {
      const grid = monthGridDays(cursor)
      expect(grid).toHaveLength(42)
      expect(grid[0]?.getDay()).toBe(1)
      cursor = addMonths(cursor, 1)
    }
  })

  it('begint op de maandag van de week waarin de 1e valt', () => {
    // 1 september 2026 is een dinsdag -> raster begint maandag 31 augustus
    expect(toLocalDate(monthGridDays(d('2026-09-15'))[0] ?? new Date(NaN))).toBe('2026-08-31')
  })

  it('begint een week eerder als de 1e op zondag valt', () => {
    // 1 februari 2026 is een zondag -> hoort bij de week die op 26 januari begint
    const grid = monthGridDays(d('2026-02-10'))
    expect(toLocalDate(grid[0] ?? new Date(NaN))).toBe('2026-01-26')
    expect(toLocalDate(grid[41] ?? new Date(NaN))).toBe('2026-03-08')
  })

  it('bevat elke dag van de maand precies één keer', () => {
    const grid = monthGridDays(d('2026-05-15'))
    const dates = grid.map(toLocalDate)
    for (let day = 1; day <= 31; day += 1) {
      const iso = `2026-05-${String(day).padStart(2, '0')}`
      expect(dates.filter((value) => value === iso)).toHaveLength(1)
    }
  })

  it('levert 42 aaneengesloten dagen om 00:00', () => {
    const grid = monthGridDays(d('2026-03-10'))

    // Eerst de lengte vastleggen: anders zou een lege array de vergelijkingen
    // hieronder over nul elementen laten gaan en de test zonder één echte
    // controle laten slagen.
    expect(grid).toHaveLength(42)
    expect(grid.map((day) => toTimeString(day))).toEqual(Array<string>(42).fill('00:00'))

    const first = grid[0] as Date
    const offsets = grid.map((day) => differenceInCalendarDays(day, first))
    expect(offsets).toEqual(Array.from({ length: 42 }, (_unused, index) => index))
  })
})

describe('weekDays', () => {
  it('levert zeven dagen met maandag voorop', () => {
    const days = weekDays(d('2026-09-23'))
    expect(days).toHaveLength(7)
    expect(days.map(toLocalDate)).toEqual([
      '2026-09-21',
      '2026-09-22',
      '2026-09-23',
      '2026-09-24',
      '2026-09-25',
      '2026-09-26',
      '2026-09-27',
    ])
  })

  it('geeft voor zondag de week die de maandag ervoor begon', () => {
    expect(toLocalDate(weekDays(d('2026-09-20'))[0] ?? new Date(NaN))).toBe('2026-09-14')
    expect(toLocalDate(weekDays(d('2026-09-20'))[6] ?? new Date(NaN))).toBe('2026-09-20')
  })
})

describe('isoWeekNumber', () => {
  it('telt volgens de donderdagregel binnen het jaar', () => {
    expect(isoWeekNumber(d('2026-09-21'))).toBe(39)
    expect(isoWeekNumber(d('2026-09-27'))).toBe(39)
    expect(isoWeekNumber(d('2026-09-28'))).toBe(40)
    expect(isoWeekNumber(d('2026-09-20'))).toBe(38)
  })

  it('rekent 1 januari 2026 (donderdag) tot week 1', () => {
    expect(isoWeekNumber(d('2026-01-01'))).toBe(1)
    expect(isoWeekNumber(d('2025-12-29'))).toBe(1)
    expect(isoWeekNumber(d('2025-12-28'))).toBe(52)
  })

  it('kent jaren met 53 weken', () => {
    expect(isoWeekNumber(d('2020-12-31'))).toBe(53)
    expect(isoWeekNumber(d('2021-01-01'))).toBe(53)
    expect(isoWeekNumber(d('2021-01-03'))).toBe(53)
    expect(isoWeekNumber(d('2021-01-04'))).toBe(1)
    expect(isoWeekNumber(d('2016-01-03'))).toBe(53)
    expect(isoWeekNumber(d('2016-01-04'))).toBe(1)
    expect(isoWeekNumber(d('2026-12-31'))).toBe(53)
    expect(isoWeekNumber(d('2027-01-03'))).toBe(53)
    expect(isoWeekNumber(d('2027-01-04'))).toBe(1)
  })

  it('geeft elke dag van dezelfde week hetzelfde nummer', () => {
    const numbers = weekDays(d('2026-12-31')).map(isoWeekNumber)
    expect(new Set(numbers).size).toBe(1)
  })

  it('blijft binnen 1..53 voor elke dag van vijf jaar', () => {
    let cursor = d('2023-01-01')
    const last = d('2028-01-01')
    let previous = isoWeekNumber(cursor)
    while (cursor.getTime() < last.getTime()) {
      const week = isoWeekNumber(cursor)
      expect(week).toBeGreaterThanOrEqual(1)
      expect(week).toBeLessThanOrEqual(53)
      // het nummer verandert alleen op maandag
      if (cursor.getDay() !== 1) expect(week).toBe(previous)
      previous = week
      cursor = addDays(cursor, 1)
    }
  })
})

describe('formatMonthYear / formatDayLong / formatDayShort', () => {
  it('schrijft maand en jaar uit', () => {
    expect(formatMonthYear(d('2026-09-20'))).toBe('september 2026')
    expect(formatMonthYear(d('2026-01-01'))).toBe('januari 2026')
  })

  it('schrijft de volledige dag uit', () => {
    expect(formatDayLong(d('2026-09-20'))).toBe('zondag 20 september 2026')
    expect(formatDayLong(d('2026-09-21'))).toBe('maandag 21 september 2026')
    expect(formatDayLong(d('2024-02-29'))).toBe('donderdag 29 februari 2024')
  })

  it('kort de dag af zonder voorloopnul', () => {
    expect(formatDayShort(d('2026-09-20'))).toBe('20 sep')
    expect(formatDayShort(d('2026-03-05'))).toBe('5 mrt')
    expect(formatDayShort(d('2026-05-01'))).toBe('1 mei')
  })
})

describe('formatTimeRange', () => {
  it('meldt een hele dag', () => {
    expect(formatTimeRange(d('2026-09-20T00:00'), d('2026-09-20T23:59'), true)).toBe('Hele dag')
  })

  it('toont start en eind met een en-dash', () => {
    const result = formatTimeRange(d('2026-09-20T09:00'), d('2026-09-20T10:30'), false)
    expect(result).toBe('09:00 – 10:30')
    expect(result).toContain('–')
    expect(result).not.toContain('-')
  })

  it('toont alleen de starttijd als begin en eind dezelfde minuut zijn', () => {
    expect(formatTimeRange(d('2026-09-20T09:00'), d('2026-09-20T09:00'), false)).toBe('09:00')
    expect(formatTimeRange(d('2026-09-20T09:00:05'), d('2026-09-20T09:00:55'), false)).toBe('09:00')
  })

  it('toont wél een bereik als dezelfde kloktijd op een andere dag valt', () => {
    expect(formatTimeRange(d('2026-09-20T09:00'), d('2026-09-21T09:00'), false)).toBe(
      '09:00 – 09:00',
    )
  })
})

describe('formatRangeHeading', () => {
  it('toont maand en jaar in de maandweergave', () => {
    expect(formatRangeHeading('month', d('2026-09-20'))).toBe('september 2026')
  })

  it('voegt maand en jaar samen als de week in één maand valt', () => {
    expect(formatRangeHeading('week', d('2026-09-23'))).toBe(
      'Week 39 · 21 – 27 september 2026',
    )
  })

  it('toont beide maanden als de week de maandgrens kruist', () => {
    expect(formatRangeHeading('week', d('2026-09-30'))).toBe(
      'Week 40 · 28 september – 4 oktober 2026',
    )
  })

  it('toont beide jaren als de week de jaargrens kruist', () => {
    expect(formatRangeHeading('week', d('2026-12-31'))).toBe(
      'Week 53 · 28 december 2026 – 3 januari 2027',
    )
  })

  it('gebruikt dezelfde kop voor elke dag van dezelfde week', () => {
    const headings = weekDays(d('2026-09-23')).map((day) => formatRangeHeading('week', day))
    expect(new Set(headings).size).toBe(1)
  })

  it('toont de startdatum in de agendaweergave', () => {
    expect(formatRangeHeading('agenda', d('2026-09-20'))).toBe('Agenda vanaf 20 september 2026')
    expect(formatRangeHeading('agenda', d('2026-09-20T17:30'))).toBe(
      'Agenda vanaf 20 september 2026',
    )
  })
})

describe('rangesOverlap', () => {
  const aStart = d('2026-09-20T10:00')
  const aEnd = d('2026-09-20T11:00')

  it('herkent echte overlap', () => {
    expect(rangesOverlap(aStart, aEnd, d('2026-09-20T10:30'), d('2026-09-20T11:30'))).toBe(true)
    expect(rangesOverlap(aStart, aEnd, d('2026-09-20T09:30'), d('2026-09-20T10:30'))).toBe(true)
  })

  it('herkent volledige omsluiting, in beide richtingen', () => {
    expect(rangesOverlap(aStart, aEnd, d('2026-09-20T09:00'), d('2026-09-20T12:00'))).toBe(true)
    expect(rangesOverlap(aStart, aEnd, d('2026-09-20T10:15'), d('2026-09-20T10:45'))).toBe(true)
  })

  it('laat aanrakende randen niet meetellen', () => {
    expect(rangesOverlap(aStart, aEnd, d('2026-09-20T11:00'), d('2026-09-20T12:00'))).toBe(false)
    expect(rangesOverlap(aStart, aEnd, d('2026-09-20T09:00'), d('2026-09-20T10:00'))).toBe(false)
  })

  it('herkent gescheiden bereiken', () => {
    expect(rangesOverlap(aStart, aEnd, d('2026-09-21T10:00'), d('2026-09-21T11:00'))).toBe(false)
  })

  it('is symmetrisch', () => {
    const bStart = d('2026-09-20T10:30')
    const bEnd = d('2026-09-20T11:30')
    expect(rangesOverlap(aStart, aEnd, bStart, bEnd)).toBe(
      rangesOverlap(bStart, bEnd, aStart, aEnd),
    )
  })
})

describe('in een tijdzone met zomertijd (Europe/Amsterdam)', () => {
  useTimeZone('Europe/Amsterdam')

  it('bouwt datums lokaal, nooit via new Date(string)', () => {
    const parsed = parseLocal('2026-06-15')
    expect(parsed.getDate()).toBe(15)
    expect(parsed.getHours()).toBe(0)
    // de UTC-interpretatie van dezelfde string ligt twee uur eerder
    expect(parsed.getTime()).not.toBe(new Date('2026-06-15').getTime())
  })

  it('telt de dag waarop de klok vooruit gaat als één hele dag', () => {
    // 29 maart 2026: 02:00 -> 03:00
    expect(differenceInCalendarDays(d('2026-03-30'), d('2026-03-29'))).toBe(1)
    expect(differenceInCalendarDays(d('2026-03-29'), d('2026-03-28'))).toBe(1)
    expect(differenceInCalendarDays(d('2026-03-30T00:30'), d('2026-03-28T23:30'))).toBe(2)
  })

  it('telt de dag waarop de klok terug gaat als één hele dag', () => {
    // 25 oktober 2026: 03:00 -> 02:00
    expect(differenceInCalendarDays(d('2026-10-26'), d('2026-10-25'))).toBe(1)
    expect(differenceInCalendarDays(d('2026-10-25'), d('2026-10-24'))).toBe(1)
  })

  it('houdt addDays op middernacht over de zomertijdsprong heen', () => {
    expect(toLocalDateTime(addDays(d('2026-03-28'), 1))).toBe('2026-03-29T00:00')
    expect(toLocalDateTime(addDays(d('2026-10-24'), 1))).toBe('2026-10-25T00:00')
    expect(toLocalDateTime(addDays(d('2026-03-28T09:00'), 2))).toBe('2026-03-30T09:00')
  })

  it('houdt het maandraster van maart op 42 dagen om 00:00', () => {
    const grid = monthGridDays(d('2026-03-15'))
    expect(grid).toHaveLength(42)
    expect(grid.every((day) => toTimeString(day) === '00:00')).toBe(true)
  })

  it('houdt weekgrenzen heel rond de omschakeling', () => {
    expect(toLocalDate(startOfWeek(d('2026-03-29')))).toBe('2026-03-23')
    expect(toLocalDate(endOfWeek(d('2026-03-23')))).toBe('2026-03-29')
  })
})

describe('in een tijdzone achter UTC (America/New_York)', () => {
  useTimeZone('America/New_York')

  it('laat een datum-only string niet naar de vorige dag verspringen', () => {
    const parsed = parseLocal('2026-09-20')
    expect(toLocalDate(parsed)).toBe('2026-09-20')
    expect(parsed.getHours()).toBe(0)
    // new Date('2026-09-20') zou hier op 19 september 20:00 uitkomen
    expect(new Date('2026-09-20').getDate()).toBe(19)
  })

  it('houdt de heen-en-weerconversie stabiel', () => {
    expect(toLocalDateTime(parseLocal('2026-09-20T23:30'))).toBe('2026-09-20T23:30')
  })
})
