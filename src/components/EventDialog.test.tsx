/**
 * EventDialog vertaalt formulierstaat naar een `EventDraft`; dat is de
 * kernhandeling van de app en het grootste bestand van het project. Deze tests
 * dekken die vertaling: het trimmen van tekstvelden, de T00:00/T23:59-vorm van
 * een hele-dag-event, het behoud van `id` én `exceptions` bij bewerken (anders
 * keren handmatig geschrapte losse afspraken stil terug), de inline validatie
 * van een lege titel en het stille herstel van een te vroeg einde.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { CalendarEvent, Category, EventDraft } from '../types'
import { parseLocal } from '../lib/date'
import { EventDialog } from './EventDialog'

afterEach(cleanup)

const CATEGORIES: Category[] = [
  { id: 'cat-werk', name: 'Werk', color: '#3b82f6' },
  { id: 'cat-prive', name: 'Persoonlijk', color: '#22c55e' },
]

const BESTAAND: CalendarEvent = {
  id: 'evt-1',
  title: 'Teamoverleg',
  description: 'Wekelijkse stand-up',
  location: 'Zaal 2',
  allDay: false,
  start: '2026-09-21T09:00',
  end: '2026-09-21T10:30',
  categoryId: 'cat-werk',
  recurrence: { freq: 'weekly', interval: 1, byWeekday: [1], end: { kind: 'never' } },
  exceptions: [],
  createdAt: '2026-09-01T08:00:00.000Z',
  updatedAt: '2026-09-01T08:00:00.000Z',
}

function setup(overrides: Partial<Parameters<typeof EventDialog>[0]> = {}) {
  const onSave = vi.fn<(draft: EventDraft) => void>()
  const onClose = vi.fn()
  const onDelete = vi.fn()
  const onDeleteOccurrence = vi.fn()
  render(
    <EventDialog
      open
      event={undefined}
      initialDate={parseLocal('2026-09-21T09:00')}
      categories={CATEGORIES}
      onSave={onSave}
      onDelete={onDelete}
      onDeleteOccurrence={onDeleteOccurrence}
      onClose={onClose}
      occurrenceDate={undefined}
      {...overrides}
    />,
  )
  return { onSave, onClose, onDelete, onDeleteOccurrence, user: userEvent.setup() }
}

/** De eerste draft die aan `onSave` is doorgegeven. */
function firstDraft(onSave: ReturnType<typeof vi.fn>): EventDraft {
  const call = onSave.mock.calls[0]
  expect(call, 'onSave is niet aangeroepen').toBeDefined()
  return (call as [EventDraft])[0]
}

describe('EventDialog — opslaan van een nieuw evenement', () => {
  it('opent met de titel in focus en de voorgestelde datum ingevuld', async () => {
    setup()
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Nieuw evenement')
    await waitFor(() => expect(screen.getByLabelText('Titel')).toHaveFocus())
    expect(screen.getByLabelText('Start')).toHaveValue('2026-09-21')
  })

  it('slaat een volledig ingevuld formulier op als draft en sluit daarna', async () => {
    const { onSave, onClose, user } = setup()

    await user.type(screen.getByLabelText('Titel'), '  Sprintreview  ')
    await user.type(screen.getByLabelText('Locatie'), ' Zaal 3 ')
    await user.type(screen.getByLabelText('Omschrijving'), ' Demo ')
    await user.selectOptions(screen.getByLabelText('Categorie'), 'cat-prive')
    await user.clear(screen.getByLabelText('Starttijd'))
    await user.type(screen.getByLabelText('Starttijd'), '13:00')

    await user.click(screen.getByRole('button', { name: 'Opslaan' }))

    expect(onSave).toHaveBeenCalledTimes(1)
    const draft = firstDraft(onSave)
    expect(draft.id).toBeUndefined()
    // De titel wordt getrimd opgeslagen, niet zoals ingetypt.
    expect(draft.title).toBe('Sprintreview')
    expect(draft.location).toBe('Zaal 3')
    expect(draft.description).toBe('Demo')
    expect(draft.categoryId).toBe('cat-prive')
    expect(draft.allDay).toBe(false)
    expect(draft.start).toBe('2026-09-21T13:00')
    expect(draft.recurrence.freq).toBe('none')
    expect(draft.exceptions).toEqual([])
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('weigert op te slaan zonder titel en meldt dat toegankelijk', async () => {
    const { onSave, onClose, user } = setup()

    await user.click(screen.getByRole('button', { name: 'Opslaan' }))

    expect(onSave).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    const titel = screen.getByLabelText('Titel')
    expect(titel).toHaveAttribute('aria-invalid', 'true')
    expect(titel).toHaveAccessibleDescription('Geef het evenement een titel')
    expect(titel).toHaveFocus()

    // Zodra er wel een titel staat verdwijnt de fout en lukt het opslaan.
    await user.type(titel, 'Sprintreview')
    expect(titel).toHaveAttribute('aria-invalid', 'false')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('toont een fout bij een eind vóór de start en herstelt dat stil bij het verlaten van het veld', async () => {
    const { onSave, user } = setup()

    await user.type(screen.getByLabelText('Titel'), 'Sprintreview')
    const einde = screen.getByLabelText('Einde')
    await user.clear(einde)
    await user.type(einde, '2026-09-20')

    // Zolang de cursor in de eindgroep staat, is de fout zichtbaar.
    expect(einde).toHaveAttribute('aria-invalid', 'true')
    expect(einde).toHaveAccessibleDescription('Het einde ligt vóór de start')

    // Bij het verlaten van de groep wordt het einde teruggezet achter de start.
    await user.click(screen.getByLabelText('Locatie'))
    expect(einde).toHaveValue('2026-09-21')
    expect(einde).toHaveAttribute('aria-invalid', 'false')

    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    const draft = firstDraft(onSave)
    expect(draft.start).toBe('2026-09-21T09:00')
    expect(draft.end).toBe('2026-09-21T10:00')
  })

  it('slaat een hele-dag-event op van T00:00 tot T23:59', async () => {
    const { onSave, user } = setup()

    await user.type(screen.getByLabelText('Titel'), 'Vrije dag')
    await user.click(screen.getByRole('switch', { name: /Hele dag/ }))
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))

    const draft = firstDraft(onSave)
    expect(draft.allDay).toBe(true)
    expect(draft.start).toBe('2026-09-21T00:00')
    expect(draft.end).toBe('2026-09-21T23:59')
  })

  it('bouwt een wekelijkse herhaling met interval en einde na N keer', async () => {
    const { onSave, user } = setup()

    await user.type(screen.getByLabelText('Titel'), 'Sporten')
    await user.selectOptions(screen.getByLabelText('Frequentie'), 'weekly')
    await user.clear(screen.getByLabelText('Herhaal elke'))
    await user.type(screen.getByLabelText('Herhaal elke'), '2')
    await user.click(screen.getByRole('radio', { name: 'Na' }))
    await user.clear(screen.getByLabelText('Aantal keer'))
    await user.type(screen.getByLabelText('Aantal keer'), '8')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))

    const draft = firstDraft(onSave)
    expect(draft.recurrence.freq).toBe('weekly')
    expect(draft.recurrence.interval).toBe(2)
    expect(draft.recurrence.end).toEqual({ kind: 'count', count: 8 })
  })
})

describe('EventDialog — bewerken van een bestaand evenement', () => {
  it('vult het formulier met het event en bewaart id en exceptions bij opslaan', async () => {
    const { onSave, user } = setup({
      event: { ...BESTAAND, exceptions: ['2026-09-28'] },
      occurrenceDate: '2026-09-21',
    })

    expect(screen.getByRole('dialog')).toHaveAccessibleName('Evenement bewerken')
    expect(screen.getByLabelText('Titel')).toHaveValue('Teamoverleg')
    expect(screen.getByLabelText('Locatie')).toHaveValue('Zaal 2')
    expect(screen.getByLabelText('Starttijd')).toHaveValue('09:00')

    await user.clear(screen.getByLabelText('Titel'))
    await user.type(screen.getByLabelText('Titel'), 'Teamoverleg XL')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))

    const draft = firstDraft(onSave)
    expect(draft.id).toBe('evt-1')
    expect(draft.title).toBe('Teamoverleg XL')
    expect(draft.exceptions).toEqual(['2026-09-28'])
    expect(draft.recurrence.freq).toBe('weekly')
  })

  it('laat bij een reeks kiezen tussen deze afspraak en de hele reeks', async () => {
    const { onDelete, onDeleteOccurrence, user } = setup({
      event: BESTAAND,
      occurrenceDate: '2026-09-21',
    })

    await user.click(screen.getByRole('button', { name: 'Verwijderen' }))

    // De keuzedialoog is een eigen modal met een eigen beginfocus.
    const keuze = screen.getByRole('dialog', { name: 'Verwijderen uit reeks' })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Annuleren' })).toHaveFocus(),
    )

    await user.click(
      screen.getByRole('button', { name: 'Alleen deze afspraak' }),
    )
    expect(onDeleteOccurrence).toHaveBeenCalledTimes(1)
    expect(onDeleteOccurrence.mock.calls[0]?.[1]).toBe('2026-09-21')
    expect(onDelete).not.toHaveBeenCalled()
    expect(keuze).not.toBeInTheDocument()
  })
})
