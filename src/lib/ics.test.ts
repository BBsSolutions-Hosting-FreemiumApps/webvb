import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CalendarEvent, Category, Recurrence } from '../types'
import { toLocalDateTime } from './date'
import { downloadIcs, eventsToIcs, icsToEvents } from './ics'

/* ------------------------------------------------------------------ */
/* Hulpmiddelen                                                        */
/* ------------------------------------------------------------------ */

const CATEGORIES: Category[] = [
  { id: 'cat-werk', name: 'Werk', color: '#3b82f6' },
  { id: 'cat-prive', name: 'Persoonlijk', color: '#22c55e' },
]

const NO_REPEAT: Recurrence = { freq: 'none', interval: 1, end: { kind: 'never' } }

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'evt-1',
    title: 'Teamoverleg',
    description: '',
    location: '',
    allDay: false,
    start: '2026-09-20T09:00',
    end: '2026-09-20T10:30',
    categoryId: 'cat-werk',
    recurrence: NO_REPEAT,
    exceptions: [],
    createdAt: '2026-09-01T08:00:00.000Z',
    updatedAt: '2026-09-05T11:30:00.000Z',
    ...overrides,
  }
}

const encoder = new TextEncoder()

function octets(value: string): number {
  return encoder.encode(value).length
}

/** Splitst op CRLF en laat de lege regel na het afsluitende CRLF weg. */
function lines(ics: string): string[] {
  const parts = ics.split('\r\n')
  if (parts[parts.length - 1] === '') parts.pop()
  return parts
}

/** Ontvouwt gevouwen regels weer tot logische regels. */
function unfold(ics: string): string[] {
  const out: string[] = []
  for (const line of lines(ics)) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length > 0) {
      out[out.length - 1] = `${out[out.length - 1] ?? ''}${line.slice(1)}`
      continue
    }
    out.push(line)
  }
  return out
}

/** De eerste logische regel die met `prefix` begint. */
function logicalLine(ics: string, prefix: string): string {
  const found = unfold(ics).find((line) => line.startsWith(prefix))
  expect(found, `regel met prefix ${prefix} ontbreekt`).toBeDefined()
  return found ?? ''
}

function ics(...body: string[]): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Test//NL',
    'CALSCALE:GREGORIAN',
    ...body,
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

function vevent(...body: string[]): string[] {
  return ['BEGIN:VEVENT', 'UID:test-1@voorbeeld', 'DTSTAMP:20260901T080000Z', ...body, 'END:VEVENT']
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

describe('eventsToIcs', () => {
  it('schrijft een geldige VCALENDAR-omhulling', () => {
    const out = eventsToIcs([], CATEGORIES)
    const all = lines(out)

    expect(all[0]).toBe('BEGIN:VCALENDAR')
    expect(all).toContain('VERSION:2.0')
    expect(all).toContain('CALSCALE:GREGORIAN')
    expect(all).toContain('X-WR-CALNAME:Evenementenkalender')
    expect(all[all.length - 1]).toBe('END:VCALENDAR')
    expect(all.some((line) => line.startsWith('PRODID:'))).toBe(true)
  })

  it('gebruikt overal CRLF en eindigt met een CRLF', () => {
    const out = eventsToIcs([makeEvent()], CATEGORIES)

    expect(out.endsWith('\r\n')).toBe(true)
    // Geen losse LF of CR buiten de CRLF-paren.
    expect(out.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })

  it('schrijft alle verplichte eigenschappen per VEVENT', () => {
    const out = eventsToIcs(
      [makeEvent({ description: 'Wekelijks overleg', location: 'Zaal 2' })],
      CATEGORIES,
    )
    const all = unfold(out)

    expect(all).toContain('BEGIN:VEVENT')
    expect(all).toContain('END:VEVENT')
    expect(all.some((line) => line.startsWith('UID:'))).toBe(true)
    expect(all).toContain('DTSTAMP:20260905T113000Z')
    expect(all).toContain('SUMMARY:Teamoverleg')
    expect(all).toContain('DESCRIPTION:Wekelijks overleg')
    expect(all).toContain('LOCATION:Zaal 2')
    expect(all).toContain('CATEGORIES:Werk')
  })

  it('schrijft getimede events als floating time zonder Z-suffix', () => {
    const out = eventsToIcs([makeEvent()], CATEGORIES)

    expect(logicalLine(out, 'DTSTART')).toBe('DTSTART:20260920T090000')
    expect(logicalLine(out, 'DTEND')).toBe('DTEND:20260920T103000')
    expect(out).not.toContain('DTSTART:20260920T090000Z')
  })

  it('schrijft een hele-dag-event met een exclusieve DTEND (dag erna)', () => {
    const out = eventsToIcs(
      [makeEvent({ allDay: true, start: '2026-09-20T00:00', end: '2026-09-20T23:59' })],
      CATEGORIES,
    )

    expect(logicalLine(out, 'DTSTART')).toBe('DTSTART;VALUE=DATE:20260920')
    expect(logicalLine(out, 'DTEND')).toBe('DTEND;VALUE=DATE:20260921')
  })

  it('schrijft een meerdaags hele-dag-event met DTEND een dag na de laatste dag', () => {
    const out = eventsToIcs(
      [makeEvent({ allDay: true, start: '2026-12-30T00:00', end: '2027-01-02T23:59' })],
      CATEGORIES,
    )

    expect(logicalLine(out, 'DTSTART')).toBe('DTSTART;VALUE=DATE:20261230')
    expect(logicalLine(out, 'DTEND')).toBe('DTEND;VALUE=DATE:20270103')
  })

  it('escapet backslash, komma, puntkomma en newline', () => {
    const out = eventsToIcs(
      [
        makeEvent({
          title: 'Kerst; cadeaus, gezelligheid',
          description: 'Regel 1\nRegel 2\\einde',
          location: 'Straat 1, Utrecht',
        }),
      ],
      CATEGORIES,
    )

    expect(logicalLine(out, 'SUMMARY:')).toBe('SUMMARY:Kerst\\; cadeaus\\, gezelligheid')
    expect(logicalLine(out, 'DESCRIPTION:')).toBe('DESCRIPTION:Regel 1\\nRegel 2\\\\einde')
    expect(logicalLine(out, 'LOCATION:')).toBe('LOCATION:Straat 1\\, Utrecht')
  })

  it('laat CATEGORIES weg als de categorie onbekend is', () => {
    const out = eventsToIcs([makeEvent({ categoryId: 'bestaat-niet' })], CATEGORIES)

    expect(unfold(out).some((line) => line.startsWith('CATEGORIES'))).toBe(false)
  })

  it('slaat een event met een onleesbare start over', () => {
    const out = eventsToIcs([makeEvent({ start: 'geen-datum' })], CATEGORIES)

    expect(unfold(out).some((line) => line === 'BEGIN:VEVENT')).toBe(false)
  })

  describe('RRULE', () => {
    it('schrijft een dagelijkse reeks met COUNT en zonder INTERVAL=1', () => {
      const out = eventsToIcs(
        [makeEvent({ recurrence: { freq: 'daily', interval: 1, end: { kind: 'count', count: 5 } } })],
        CATEGORIES,
      )

      expect(logicalLine(out, 'RRULE:')).toBe('RRULE:FREQ=DAILY;COUNT=5')
    })

    it('schrijft een tweewekelijkse reeks met BYDAY en UNTIL', () => {
      const out = eventsToIcs(
        [
          makeEvent({
            recurrence: {
              freq: 'weekly',
              interval: 2,
              byWeekday: [1, 3],
              end: { kind: 'until', until: '2026-12-31' },
            },
          }),
        ],
        CATEGORIES,
      )

      expect(logicalLine(out, 'RRULE:')).toBe(
        'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20261231T235959',
      )
    })

    it('schrijft BYDAY met maandag eerst en zondag laatst', () => {
      const out = eventsToIcs(
        [
          makeEvent({
            recurrence: { freq: 'weekly', interval: 1, byWeekday: [0, 6, 1], end: { kind: 'never' } },
          }),
        ],
        CATEGORIES,
      )

      expect(logicalLine(out, 'RRULE:')).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,SA,SU')
    })

    it('gebruikt bij een hele-dag-reeks een UNTIL van het type DATE', () => {
      const out = eventsToIcs(
        [
          makeEvent({
            allDay: true,
            start: '2026-09-20T00:00',
            end: '2026-09-20T23:59',
            recurrence: {
              freq: 'yearly',
              interval: 1,
              end: { kind: 'until', until: '2030-09-20' },
            },
          }),
        ],
        CATEGORIES,
      )

      expect(logicalLine(out, 'RRULE:')).toBe('RRULE:FREQ=YEARLY;UNTIL=20300920')
    })

    it('negeert BYDAY bij een maandelijkse reeks', () => {
      const out = eventsToIcs(
        [
          makeEvent({
            recurrence: { freq: 'monthly', interval: 3, byWeekday: [2], end: { kind: 'never' } },
          }),
        ],
        CATEGORIES,
      )

      expect(logicalLine(out, 'RRULE:')).toBe('RRULE:FREQ=MONTHLY;INTERVAL=3')
    })

    it('schrijft geen RRULE zonder herhaling', () => {
      const out = eventsToIcs([makeEvent()], CATEGORIES)

      expect(out).not.toContain('RRULE')
    })
  })

  describe('EXDATE', () => {
    it('schrijft uitzonderingen van een getimede reeks met de starttijd erbij', () => {
      const out = eventsToIcs(
        [
          makeEvent({
            recurrence: { freq: 'weekly', interval: 1, end: { kind: 'never' } },
            exceptions: ['2026-09-27', '2026-10-04'],
          }),
        ],
        CATEGORIES,
      )

      expect(logicalLine(out, 'EXDATE')).toBe('EXDATE:20260927T090000,20261004T090000')
    })

    it('schrijft uitzonderingen van een hele-dag-reeks als DATE', () => {
      const out = eventsToIcs(
        [
          makeEvent({
            allDay: true,
            start: '2026-09-20T00:00',
            end: '2026-09-20T23:59',
            recurrence: { freq: 'daily', interval: 1, end: { kind: 'never' } },
            exceptions: ['2026-09-22'],
          }),
        ],
        CATEGORIES,
      )

      expect(logicalLine(out, 'EXDATE')).toBe('EXDATE;VALUE=DATE:20260922')
    })
  })

  describe('regelvouwing', () => {
    it('laat een regel van precies 75 octetten ongemoeid', () => {
      // 'SUMMARY:' is 8 octetten, dus 67 tekens maken samen precies 75.
      const title = 'a'.repeat(67)
      const out = eventsToIcs([makeEvent({ title })], CATEGORIES)
      const summary = lines(out).filter((line) => line.startsWith('SUMMARY:'))

      expect(summary).toHaveLength(1)
      expect(octets(summary[0] ?? '')).toBe(75)
    })

    it('vouwt een regel van 76 octetten met CRLF + één spatie', () => {
      const title = 'a'.repeat(68)
      const out = eventsToIcs([makeEvent({ title })], CATEGORIES)
      const all = lines(out)
      const index = all.findIndex((line) => line.startsWith('SUMMARY:'))

      expect(index).toBeGreaterThanOrEqual(0)
      expect(octets(all[index] ?? '')).toBe(75)
      expect(all[index + 1]).toBe(' a')
      expect(logicalLine(out, 'SUMMARY:')).toBe(`SUMMARY:${title}`)
    })

    it('meet in octetten en knipt nooit midden in een accent-teken', () => {
      // 40 × 'é' = 80 octetten; de knip op byte 75 valt midden in een teken.
      const title = 'é'.repeat(40)
      const out = eventsToIcs([makeEvent({ title })], CATEGORIES)

      for (const line of lines(out)) {
        expect(octets(line)).toBeLessThanOrEqual(75)
      }
      expect(out).not.toContain('\uFFFD')
      expect(logicalLine(out, 'SUMMARY:')).toBe(`SUMMARY:${title}`)

      const all = lines(out)
      const index = all.findIndex((line) => line.startsWith('SUMMARY:'))
      // Terugvallen op een tekengrens levert 74 in plaats van 75 octetten op.
      expect(octets(all[index] ?? '')).toBe(74)
      expect(all[index + 1]?.startsWith(' ')).toBe(true)
    })

    it('houdt ook een lange omschrijving met accenten onder de 75 octetten', () => {
      const description = 'Eén heel lange omschrijving mét accenten — café, crème brûlée. '.repeat(6)
      const out = eventsToIcs([makeEvent({ description })], CATEGORIES)

      for (const line of lines(out)) {
        expect(octets(line)).toBeLessThanOrEqual(75)
      }
      // Gevouwen én geëscaped: pas na het teruglezen is de tekst weer gelijk.
      expect(icsToEvents(out, CATEGORIES).events[0]?.description).toBe(description)
    })
  })
})

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

describe('icsToEvents', () => {
  it('leest een eenvoudig getimed event', () => {
    const result = icsToEvents(
      ics(
        ...vevent(
          'DTSTART:20260920T090000',
          'DTEND:20260920T103000',
          'SUMMARY:Teamoverleg',
          'DESCRIPTION:Elke week',
          'LOCATION:Zaal 2',
          'CATEGORIES:Werk',
        ),
      ),
      CATEGORIES,
    )

    expect(result.warnings).toEqual([])
    expect(result.events).toHaveLength(1)

    const event = result.events[0]
    expect(event?.title).toBe('Teamoverleg')
    expect(event?.description).toBe('Elke week')
    expect(event?.location).toBe('Zaal 2')
    expect(event?.allDay).toBe(false)
    expect(event?.start).toBe('2026-09-20T09:00')
    expect(event?.end).toBe('2026-09-20T10:30')
    expect(event?.categoryId).toBe('cat-werk')
    expect(event?.recurrence).toEqual(NO_REPEAT)
    expect(event?.exceptions).toEqual([])
    expect(event?.id).toBeTruthy()
  })

  it('leest een hele-dag-event en maakt DTEND weer inclusief', () => {
    const result = icsToEvents(
      ics(
        ...vevent(
          'DTSTART;VALUE=DATE:20260920',
          'DTEND;VALUE=DATE:20260923',
          'SUMMARY:Werkweek',
        ),
      ),
      CATEGORIES,
    )

    const event = result.events[0]
    expect(event?.allDay).toBe(true)
    expect(event?.start).toBe('2026-09-20T00:00')
    expect(event?.end).toBe('2026-09-22T23:59')
  })

  it('leest een hele-dag-event van één dag', () => {
    const result = icsToEvents(
      ics(...vevent('DTSTART;VALUE=DATE:20260920', 'DTEND;VALUE=DATE:20260921', 'SUMMARY:Vrij')),
      CATEGORIES,
    )

    expect(result.events[0]?.start).toBe('2026-09-20T00:00')
    expect(result.events[0]?.end).toBe('2026-09-20T23:59')
  })

  it('rekent een Z-suffix om naar lokale tijd', () => {
    const result = icsToEvents(
      ics(...vevent('DTSTART:20260920T083000Z', 'DTEND:20260920T093000Z', 'SUMMARY:Webinar')),
      CATEGORIES,
    )

    expect(result.events[0]?.start).toBe(toLocalDateTime(new Date(Date.UTC(2026, 8, 20, 8, 30))))
    expect(result.events[0]?.end).toBe(toLocalDateTime(new Date(Date.UTC(2026, 8, 20, 9, 30))))
  })

  it('ontvouwt gevouwen regels voordat het parseert', () => {
    const folded = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:vouw-1',
      'DTSTART:20260920T090000',
      'DTEND:20260920T100000',
      'SUMMARY:Een hele lange titel die over',
      '  meerdere regels is gevouwen',
      'DESCRIPTION:deel-een',
      '\tdeel-twee',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n')

    const result = icsToEvents(folded, CATEGORIES)

    expect(result.events[0]?.title).toBe('Een hele lange titel die over meerdere regels is gevouwen')
    expect(result.events[0]?.description).toBe('deel-eendeel-twee')
  })

  it('ontescapet tekstwaarden', () => {
    const result = icsToEvents(
      ics(
        ...vevent(
          'DTSTART:20260920T090000',
          'DTEND:20260920T100000',
          'SUMMARY:Kerst\\; cadeaus\\, gezelligheid',
          'DESCRIPTION:Regel 1\\nRegel 2\\\\einde',
        ),
      ),
      CATEGORIES,
    )

    expect(result.events[0]?.title).toBe('Kerst; cadeaus, gezelligheid')
    expect(result.events[0]?.description).toBe('Regel 1\nRegel 2\\einde')
  })

  it('valt terug op "(naamloos)" als SUMMARY ontbreekt', () => {
    const result = icsToEvents(
      ics(...vevent('DTSTART:20260920T090000', 'DTEND:20260920T100000')),
      CATEGORIES,
    )

    expect(result.events[0]?.title).toBe('(naamloos)')
  })

  it('gebruikt een einde gelijk aan de start als DTEND en DURATION ontbreken', () => {
    const result = icsToEvents(
      ics(...vevent('DTSTART:20260920T090000', 'SUMMARY:Kort')),
      CATEGORIES,
    )

    expect(result.events[0]?.start).toBe('2026-09-20T09:00')
    expect(result.events[0]?.end).toBe('2026-09-20T09:00')
  })

  it('leest DURATION als er geen DTEND is', () => {
    const result = icsToEvents(
      ics(...vevent('DTSTART:20260920T090000', 'DURATION:PT1H30M', 'SUMMARY:Met duur')),
      CATEGORIES,
    )

    expect(result.events[0]?.end).toBe('2026-09-20T10:30')
  })

  it('trekt een einde vóór de start gelijk en waarschuwt', () => {
    const result = icsToEvents(
      ics(...vevent('DTSTART:20260920T090000', 'DTEND:20260920T080000', 'SUMMARY:Omgekeerd')),
      CATEGORIES,
    )

    expect(result.events[0]?.end).toBe('2026-09-20T09:00')
    expect(result.warnings.join(' ')).toContain('vóór zijn start')
  })

  describe('RRULE', () => {
    it('leest FREQ, INTERVAL, BYDAY en UNTIL terug', () => {
      const result = icsToEvents(
        ics(
          ...vevent(
            'DTSTART:20260920T090000',
            'DTEND:20260920T100000',
            'SUMMARY:Reeks',
            'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20261231T235959',
          ),
        ),
        CATEGORIES,
      )

      expect(result.events[0]?.recurrence).toEqual({
        freq: 'weekly',
        interval: 2,
        byWeekday: [1, 3],
        end: { kind: 'until', until: '2026-12-31' },
      })
    })

    it('leest COUNT terug', () => {
      const result = icsToEvents(
        ics(
          ...vevent('DTSTART:20260920T090000', 'SUMMARY:Reeks', 'RRULE:FREQ=DAILY;COUNT=5'),
        ),
        CATEGORIES,
      )

      expect(result.events[0]?.recurrence).toEqual({
        freq: 'daily',
        interval: 1,
        end: { kind: 'count', count: 5 },
      })
    })

    it('negeert BYDAY buiten een wekelijkse reeks en waarschuwt', () => {
      const result = icsToEvents(
        ics(
          ...vevent('DTSTART:20260920T090000', 'SUMMARY:Reeks', 'RRULE:FREQ=MONTHLY;BYDAY=MO'),
        ),
        CATEGORIES,
      )

      expect(result.events[0]?.recurrence).toEqual({
        freq: 'monthly',
        interval: 1,
        end: { kind: 'never' },
      })
      expect(result.warnings.join(' ')).toContain('BYDAY')
    })

    it('valt terug op geen herhaling bij een onbekende FREQ en waarschuwt', () => {
      const result = icsToEvents(
        ics(...vevent('DTSTART:20260920T090000', 'SUMMARY:Reeks', 'RRULE:FREQ=HOURLY')),
        CATEGORIES,
      )

      expect(result.events[0]?.recurrence).toEqual(NO_REPEAT)
      expect(result.warnings.join(' ')).toContain('HOURLY')
    })

    it('waarschuwt over een niet-ondersteund RRULE-onderdeel maar houdt de rest', () => {
      const result = icsToEvents(
        ics(
          ...vevent('DTSTART:20260920T090000', 'SUMMARY:Reeks', 'RRULE:FREQ=MONTHLY;BYSETPOS=-1'),
        ),
        CATEGORIES,
      )

      expect(result.events[0]?.recurrence.freq).toBe('monthly')
      expect(result.warnings.join(' ')).toContain('BYSETPOS')
    })
  })

  it('leest EXDATE terug als exceptions', () => {
    const result = icsToEvents(
      ics(
        ...vevent(
          'DTSTART:20260920T090000',
          'SUMMARY:Reeks',
          'RRULE:FREQ=WEEKLY',
          'EXDATE:20260927T090000,20261004T090000',
          'EXDATE;VALUE=DATE:20261011',
        ),
      ),
      CATEGORIES,
    )

    expect(result.events[0]?.exceptions).toEqual(['2026-09-27', '2026-10-04', '2026-10-11'])
  })

  describe('categorieën', () => {
    it('koppelt hoofdletterongevoelig aan een bestaande categorie', () => {
      const result = icsToEvents(
        ics(...vevent('DTSTART:20260920T090000', 'SUMMARY:X', 'CATEGORIES:  wErK ')),
        CATEGORIES,
      )

      expect(result.events[0]?.categoryId).toBe('cat-werk')
      expect(result.categories).toHaveLength(2)
    })

    it('maakt een nieuwe categorie met een kleur uit de palet-rotatie', () => {
      const result = icsToEvents(
        ics(
          ...vevent('DTSTART:20260920T090000', 'SUMMARY:A', 'CATEGORIES:Sport'),
          ...vevent('DTSTART:20260921T090000', 'SUMMARY:B', 'CATEGORIES:Studie'),
          ...vevent('DTSTART:20260922T090000', 'SUMMARY:C', 'CATEGORIES:sport'),
        ),
        CATEGORIES,
      )

      expect(result.categories).toHaveLength(4)
      const sport = result.categories.find((category) => category.name === 'Sport')
      const studie = result.categories.find((category) => category.name === 'Studie')

      expect(sport?.color).toMatch(/^#[0-9a-f]{6}$/)
      expect(studie?.color).toMatch(/^#[0-9a-f]{6}$/)
      expect(sport?.color).not.toBe(studie?.color)
      expect(sport?.id).not.toBe(studie?.id)
      expect(result.events[0]?.categoryId).toBe(sport?.id)
      expect(result.events[2]?.categoryId).toBe(sport?.id)
      expect(result.categories.slice(0, 2)).toEqual(CATEGORIES)
    })

    it('valt zonder CATEGORIES terug op de eerste bestaande categorie', () => {
      const result = icsToEvents(
        ics(...vevent('DTSTART:20260920T090000', 'SUMMARY:X')),
        CATEGORIES,
      )

      expect(result.events[0]?.categoryId).toBe('cat-werk')
      expect(result.categories).toEqual(CATEGORIES)
    })

    it('maakt een categorie aan als er helemaal geen bestaan', () => {
      const result = icsToEvents(ics(...vevent('DTSTART:20260920T090000', 'SUMMARY:X')), [])

      expect(result.categories).toHaveLength(1)
      expect(result.categories[0]?.name).toBe('Geïmporteerd')
      expect(result.events[0]?.categoryId).toBe(result.categories[0]?.id)
    })
  })

  describe('robuustheid', () => {
    it('waarschuwt over een onbekende eigenschap zonder te stoppen', () => {
      const result = icsToEvents(
        ics(
          ...vevent('DTSTART:20260920T090000', 'SUMMARY:X', 'X-VERZONNEN-VELD:waarde'),
        ),
        CATEGORIES,
      )

      expect(result.events).toHaveLength(1)
      expect(result.warnings.join(' ')).toContain('X-VERZONNEN-VELD')
    })

    it('slaat bekende maar irrelevante eigenschappen stil over', () => {
      const result = icsToEvents(
        ics(
          ...vevent(
            'DTSTART:20260920T090000',
            'SUMMARY:X',
            'SEQUENCE:3',
            'STATUS:CONFIRMED',
            'TRANSP:OPAQUE',
            'CLASS:PUBLIC',
          ),
        ),
        CATEGORIES,
      )

      expect(result.events).toHaveLength(1)
      expect(result.warnings).toEqual([])
    })

    it('slaat een genest VALARM volledig over', () => {
      const result = icsToEvents(
        ics(
          ...vevent(
            'DTSTART:20260920T090000',
            'SUMMARY:Met herinnering',
            'BEGIN:VALARM',
            'ACTION:DISPLAY',
            'TRIGGER:-PT15M',
            'DESCRIPTION:Bijna tijd',
            'END:VALARM',
          ),
        ),
        CATEGORIES,
      )

      expect(result.events).toHaveLength(1)
      expect(result.events[0]?.description).toBe('')
      expect(result.warnings).toEqual([])
    })

    it('slaat een VEVENT zonder DTSTART over met een waarschuwing', () => {
      const result = icsToEvents(
        ics(
          ...vevent('SUMMARY:Zonder start'),
          ...vevent('DTSTART:20260920T090000', 'SUMMARY:Wel goed'),
        ),
        CATEGORIES,
      )

      expect(result.events).toHaveLength(1)
      expect(result.events[0]?.title).toBe('Wel goed')
      expect(result.warnings.join(' ')).toContain('DTSTART')
    })

    it('geeft bij een volstrekt onleesbaar bestand lege events met een waarschuwing', () => {
      const result = icsToEvents('dit is gewoon wat tekst\nzonder enige structuur', CATEGORIES)

      expect(result.events).toEqual([])
      expect(result.warnings.length).toBeGreaterThan(0)
      expect(result.warnings.join(' ')).toContain('iCalendar')
      expect(result.categories).toEqual(CATEGORIES)
    })

    it('waarschuwt bij een leeg bestand', () => {
      const result = icsToEvents('   ', CATEGORIES)

      expect(result.events).toEqual([])
      expect(result.warnings.join(' ')).toContain('leeg')
    })

    it('waarschuwt bij een VCALENDAR zonder evenementen', () => {
      const result = icsToEvents(ics(), CATEGORIES)

      expect(result.events).toEqual([])
      expect(result.warnings.join(' ')).toContain('geen evenementen')
    })

    it('waarschuwt over een niet-afgesloten VEVENT', () => {
      const result = icsToEvents(
        ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART:20260920T090000', 'END:VCALENDAR', ''].join(
          '\r\n',
        ),
        CATEGORIES,
      )

      expect(result.events).toEqual([])
      expect(result.warnings.join(' ')).toContain('niet afgesloten')
    })

    it('gooit nooit, ook niet bij ruwe rommel', () => {
      const rommel = [
        'BEGIN:VCALENDAR',
        ':::::',
        'GEEN-DUBBELE-PUNT',
        'DTSTART;TZID=Europe/Amsterdam:20260920T090000',
        'BEGIN:VEVENT',
        'DTSTART;TZID=Europe/Amsterdam:niet-eens-een-datum',
        'DTEND:20260920T100000',
        'SUMMARY:Kapot',
        'END:VEVENT',
        'BEGIN:VEVENT',
        'DTSTART;TZID=Europe/Amsterdam:20260920T090000',
        'SUMMARY:Toch goed',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n')

      let result = icsToEvents('', CATEGORIES)
      expect(() => {
        result = icsToEvents(rommel, CATEGORIES)
      }).not.toThrow()

      expect(result.events).toHaveLength(1)
      expect(result.events[0]?.title).toBe('Toch goed')
      // TZID kan niet worden omgerekend: de wandkloktijd wordt overgenomen.
      expect(result.events[0]?.start).toBe('2026-09-20T09:00')
      expect(result.warnings.join(' ')).toContain('Europe/Amsterdam')
      expect(result.warnings.join(' ')).toContain('DTSTART')
    })

    it('geeft unieke ids aan events met dezelfde UID', () => {
      const result = icsToEvents(
        ics(
          ...vevent('DTSTART:20260920T090000', 'SUMMARY:A'),
          ...vevent('DTSTART:20260921T090000', 'SUMMARY:B'),
        ),
        CATEGORIES,
      )

      expect(result.events).toHaveLength(2)
      expect(result.events[0]?.id).not.toBe(result.events[1]?.id)
    })
  })
})

/* ------------------------------------------------------------------ */
/* Roundtrip                                                           */
/* ------------------------------------------------------------------ */

describe('roundtrip', () => {
  const originals: CalendarEvent[] = [
    makeEvent({
      id: 'a',
      title: 'Teamoverleg — wekelijks; met accenten, komma en \\ backslash',
      description: 'Regel 1\nRegel 2',
      location: 'Café Zürich, Utrecht',
      recurrence: {
        freq: 'weekly',
        interval: 2,
        byWeekday: [1, 3],
        end: { kind: 'until', until: '2026-12-31' },
      },
      exceptions: ['2026-09-30'],
    }),
    makeEvent({
      id: 'b',
      title: 'Vakantie',
      allDay: true,
      start: '2026-12-30T00:00',
      end: '2027-01-02T23:59',
      categoryId: 'cat-prive',
      recurrence: { freq: 'yearly', interval: 1, end: { kind: 'count', count: 3 } },
    }),
    makeEvent({
      id: 'c',
      title: 'Sporten',
      start: '2026-09-21T18:45',
      end: '2026-09-21T20:00',
      categoryId: 'cat-prive',
      recurrence: { freq: 'daily', interval: 3, end: { kind: 'never' } },
      exceptions: ['2026-09-24', '2026-09-27'],
    }),
  ]

  it('levert na export en import dezelfde velden op', () => {
    const result = icsToEvents(eventsToIcs(originals, CATEGORIES), CATEGORIES)

    expect(result.warnings).toEqual([])
    expect(result.categories).toEqual(CATEGORIES)
    expect(result.events).toHaveLength(originals.length)

    originals.forEach((original, index) => {
      const parsed = result.events[index]
      expect(parsed).toBeDefined()
      expect(parsed?.title).toBe(original.title)
      expect(parsed?.description).toBe(original.description)
      expect(parsed?.location).toBe(original.location)
      expect(parsed?.allDay).toBe(original.allDay)
      expect(parsed?.start).toBe(original.start)
      expect(parsed?.end).toBe(original.end)
      expect(parsed?.categoryId).toBe(original.categoryId)
      expect(parsed?.recurrence).toEqual(original.recurrence)
      expect(parsed?.exceptions).toEqual(original.exceptions)
    })
  })

  it('is stabiel over twee rondes', () => {
    const eerste = eventsToIcs(originals, CATEGORIES)
    const tussenstand = icsToEvents(eerste, CATEGORIES)
    const tweede = eventsToIcs(tussenstand.events, tussenstand.categories)

    // Alleen UID en DTSTAMP verschillen; de rest is identiek.
    const stripVolatile = (text: string): string[] =>
      text
        .split('\r\n')
        .filter((line) => !line.startsWith('UID:') && !line.startsWith('DTSTAMP:'))

    expect(stripVolatile(tweede)).toEqual(stripVolatile(eerste))
  })
})

/* ------------------------------------------------------------------ */
/* Download                                                            */
/* ------------------------------------------------------------------ */

describe('downloadIcs', () => {
  const objectUrl = 'blob:https://voorbeeld.test/abc'
  const urlApi = URL as unknown as {
    createObjectURL?: (blob: Blob) => string
    revokeObjectURL?: (url: string) => void
  }
  const originalCreate = urlApi.createObjectURL
  const originalRevoke = urlApi.revokeObjectURL
  const realCreateElement = document.createElement.bind(document)

  afterEach(() => {
    urlApi.createObjectURL = originalCreate
    urlApi.revokeObjectURL = originalRevoke
    vi.restoreAllMocks()
  })

  function installStubs(): {
    createObjectURL: ReturnType<typeof vi.fn>
    revokeObjectURL: ReturnType<typeof vi.fn>
    click: ReturnType<typeof vi.fn>
    anchors: HTMLAnchorElement[]
  } {
    const createObjectURL = vi.fn(() => objectUrl)
    const revokeObjectURL = vi.fn()
    const click = vi.fn()
    const anchors: HTMLAnchorElement[] = []

    urlApi.createObjectURL = createObjectURL as unknown as (blob: Blob) => string
    urlApi.revokeObjectURL = revokeObjectURL as unknown as (url: string) => void

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const element = realCreateElement(tagName)
      if (tagName === 'a') {
        const anchor = element as HTMLAnchorElement
        anchor.click = click
        anchors.push(anchor)
      }
      return element
    })

    return { createObjectURL, revokeObjectURL, click, anchors }
  }

  it('maakt een blob met het juiste mediatype en klikt een tijdelijke anchor aan', () => {
    const stubs = installStubs()
    const contents = eventsToIcs([makeEvent()], CATEGORIES)

    downloadIcs('kalender.ics', contents)

    expect(stubs.createObjectURL).toHaveBeenCalledTimes(1)
    const blob = stubs.createObjectURL.mock.calls[0]?.[0] as Blob | undefined
    expect(blob).toBeInstanceOf(Blob)
    expect(blob?.type).toBe('text/calendar;charset=utf-8')

    expect(stubs.anchors).toHaveLength(1)
    expect(stubs.anchors[0]?.download).toBe('kalender.ics')
    expect(stubs.anchors[0]?.href).toBe(objectUrl)
    expect(stubs.click).toHaveBeenCalledTimes(1)
  })

  it('ruimt de object-URL en de anchor weer op', () => {
    const stubs = installStubs()

    downloadIcs('kalender.ics', 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n')

    expect(stubs.revokeObjectURL).toHaveBeenCalledWith(objectUrl)
    expect(document.body.contains(stubs.anchors[0] ?? null)).toBe(false)
  })

  it('vult een ontbrekende .ics-extensie aan', () => {
    const stubs = installStubs()

    downloadIcs('mijn agenda', 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n')

    expect(stubs.anchors[0]?.download).toBe('mijn agenda.ics')
  })

  it('doet niets als object-URLs niet beschikbaar zijn', () => {
    const createElement = vi.spyOn(document, 'createElement')
    urlApi.createObjectURL = undefined

    expect(() => downloadIcs('kalender.ics', 'BEGIN:VCALENDAR\r\n')).not.toThrow()
    expect(createElement).not.toHaveBeenCalled()
  })
})
