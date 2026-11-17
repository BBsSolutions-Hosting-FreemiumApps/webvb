/**
 * Regressiewachters rond de zomertijdovergang.
 *
 * `recurrence.test.ts`, `occurrences.test.ts` en `ics.test.ts` draaien allemaal
 * in de tijdzone van de machine (hier UTC) en zien daarom precies de klasse
 * fouten niet waar het bouwcontract voor waarschuwt: millisecondenrekenwerk op
 * lokale tijd. Onder UTC blijft zo'n fout onzichtbaar; in Nederland verschuift
 * een afspraak van 09:00 op 29 maart naar 10:00.
 *
 * Dit bestand staat los van de andere tests omdat `process.env.TZ` per
 * workerproces geldt: zo blijven de bestaande UTC-tests ongemoeid.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { CalendarEvent, Recurrence } from '../types'
import { parseLocal, toLocalDateTime } from './date'
import { expandOccurrences } from './recurrence'
import { groupByDate, occurrencesInRange } from './occurrences'

const nodeEnv: Record<string, string | undefined> = (
  globalThis as unknown as { process: { env: Record<string, string | undefined> } }
).process.env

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

const NO_REPEAT: Recurrence = { freq: 'none', interval: 1, end: { kind: 'never' } }

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'evt-1',
    title: 'Teamoverleg',
    description: '',
    location: '',
    allDay: false,
    start: '2026-03-27T09:00',
    end: '2026-03-27T10:00',
    categoryId: 'cat-werk',
    recurrence: NO_REPEAT,
    exceptions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('herhalingen rond de zomertijd (Europe/Amsterdam)', () => {
  useTimeZone('Europe/Amsterdam')

  it('houdt de kloktijd van een dagelijkse reeks gelijk over de sprong vooruit', () => {
    // 29 maart 2026: 02:00 -> 03:00.
    const event = makeEvent({
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'count', count: 5 } },
    })

    const dates = expandOccurrences(
      event,
      parseLocal('2026-03-27T00:00'),
      parseLocal('2026-03-31T23:59'),
    )

    expect(dates.map(toLocalDateTime)).toEqual([
      '2026-03-27T09:00',
      '2026-03-28T09:00',
      '2026-03-29T09:00',
      '2026-03-30T09:00',
      '2026-03-31T09:00',
    ])
  })

  it('houdt de kloktijd gelijk over de sprong terug', () => {
    // 25 oktober 2026: 03:00 -> 02:00.
    const event = makeEvent({
      start: '2026-10-23T09:00',
      end: '2026-10-23T10:00',
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'count', count: 4 } },
    })

    const dates = expandOccurrences(
      event,
      parseLocal('2026-10-23T00:00'),
      parseLocal('2026-10-26T23:59'),
    )

    expect(dates.map(toLocalDateTime)).toEqual([
      '2026-10-23T09:00',
      '2026-10-24T09:00',
      '2026-10-25T09:00',
      '2026-10-26T09:00',
    ])
  })

  it('raakt een afspraak in het weggevallen uur niet kwijt', () => {
    // 02:30 bestaat niet op 29 maart 2026; de reeks mag er geen dag door missen.
    const event = makeEvent({
      start: '2026-03-27T02:30',
      end: '2026-03-27T03:30',
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'count', count: 4 } },
    })

    const dates = expandOccurrences(
      event,
      parseLocal('2026-03-27T00:00'),
      parseLocal('2026-03-30T23:59'),
    )

    expect(dates).toHaveLength(4)
    expect(dates.map((date) => toLocalDateTime(date).slice(0, 10))).toEqual([
      '2026-03-27',
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
    ])
  })

  it('houdt een wekelijkse reeks op dezelfde weekdag en kloktijd over de sprong heen', () => {
    const event = makeEvent({
      start: '2026-03-25T20:00',
      end: '2026-03-25T21:00',
      recurrence: { freq: 'weekly', interval: 1, byWeekday: [3], end: { kind: 'count', count: 3 } },
    })

    const dates = expandOccurrences(
      event,
      parseLocal('2026-03-01T00:00'),
      parseLocal('2026-04-30T23:59'),
    )

    expect(dates.map(toLocalDateTime)).toEqual([
      '2026-03-25T20:00',
      '2026-04-01T20:00',
      '2026-04-08T20:00',
    ])
  })

  it('levert via occurrencesInRange dezelfde kloktijden op rond de omschakeling', () => {
    const event = makeEvent({
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'never' } },
    })

    const result = occurrencesInRange(
      [event],
      parseLocal('2026-03-28T00:00'),
      parseLocal('2026-03-30T23:59'),
    )

    expect(result.map((occurrence) => toLocalDateTime(occurrence.start))).toEqual([
      '2026-03-28T09:00',
      '2026-03-29T09:00',
      '2026-03-30T09:00',
    ])
    expect(result.map((occurrence) => toLocalDateTime(occurrence.end))).toEqual([
      '2026-03-28T10:00',
      '2026-03-29T10:00',
      '2026-03-30T10:00',
    ])
    expect(result.map((occurrence) => occurrence.date)).toEqual([
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
    ])
  })

  it('houdt een hele-dag-event op één kalenderdag op de dag van de sprong vooruit', () => {
    // 29 maart duurt maar 23 uur. Met millisecondenrekenwerk zou 00:00 + 23u59m
    // ná middernacht uitkomen en zou het event op 30 maart een tweede keer
    // opduiken (en in de maandweergave dus dubbel staan).
    const event = makeEvent({
      allDay: true,
      start: '2026-03-20T00:00',
      end: '2026-03-20T23:59',
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'never' } },
    })

    const result = occurrencesInRange(
      [event],
      parseLocal('2026-03-28T00:00'),
      parseLocal('2026-03-30T23:59'),
    )

    expect(result.map((occurrence) => toLocalDateTime(occurrence.end))).toEqual([
      '2026-03-28T23:59',
      '2026-03-29T23:59',
      '2026-03-30T23:59',
    ])

    const grouped = groupByDate(result)
    expect([...grouped.keys()]).toEqual(['2026-03-28', '2026-03-29', '2026-03-30'])
    for (const [date, bucket] of grouped) {
      expect(bucket.map((occurrence) => occurrence.key)).toEqual([`evt-1::${date}`])
    }
  })

  it('houdt een hele-dag-event op één kalenderdag op de dag van de sprong terug', () => {
    // 25 oktober duurt 25 uur; het event mag zijn laatste uur niet verliezen.
    const event = makeEvent({
      allDay: true,
      start: '2026-10-20T00:00',
      end: '2026-10-20T23:59',
      recurrence: { freq: 'daily', interval: 1, end: { kind: 'never' } },
    })

    const result = occurrencesInRange(
      [event],
      parseLocal('2026-10-24T00:00'),
      parseLocal('2026-10-26T23:59'),
    )

    expect(result.map((occurrence) => toLocalDateTime(occurrence.end))).toEqual([
      '2026-10-24T23:59',
      '2026-10-25T23:59',
      '2026-10-26T23:59',
    ])
    expect([...groupByDate(result).keys()]).toEqual([
      '2026-10-24',
      '2026-10-25',
      '2026-10-26',
    ])
  })

  it('laat een meerdaags event op de sprongdag niet een extra kalenderdag oppikken', () => {
    const event = makeEvent({
      allDay: true,
      start: '2026-03-28T00:00',
      end: '2026-03-30T23:59',
      recurrence: NO_REPEAT,
    })

    const result = occurrencesInRange(
      [event],
      parseLocal('2026-03-01T00:00'),
      parseLocal('2026-04-30T23:59'),
    )

    expect(result).toHaveLength(1)
    expect(result.map((occurrence) => toLocalDateTime(occurrence.end))).toEqual([
      '2026-03-30T23:59',
    ])
    expect([...groupByDate(result).keys()]).toEqual([
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
    ])
  })
})
