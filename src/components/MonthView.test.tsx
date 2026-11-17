/**
 * Het bouwcontract eist van het maandraster: pijltjes per dag, PageUp/PageDown
 * per maand, Home/End naar begin/eind van de week en *precies één* dagcel met
 * `tabIndex=0`. MonthView doet dat met een niet-triviaal mechanisme — een map
 * van cel-refs plus een `pendingFocus`-ref die de focus uitstelt tot de dag na
 * een ankerverschuiving in het raster staat. Deze tests leggen dat vast, zodat
 * een voor de hand liggende ingreep (een dependency-array op het focus-effect)
 * niet stil de toetsenbordbediening sloopt.
 */

import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { CalendarEvent, Category, Occurrence } from '../types'
import { parseLocal, startOfMonth } from '../lib/date'
import { MonthView } from './MonthView'

afterEach(cleanup)

const CATEGORIES: Category[] = [{ id: 'cat-werk', name: 'Werk', color: '#3b82f6' }]

function makeEvent(id: string, title: string, start: string, end: string): CalendarEvent {
  return {
    id,
    title,
    description: '',
    location: '',
    allDay: false,
    start,
    end,
    categoryId: 'cat-werk',
    recurrence: { freq: 'none', interval: 1, end: { kind: 'never' } },
    exceptions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function makeOccurrence(id: string, title: string, start: string, end: string): Occurrence {
  const event = makeEvent(id, title, start, end)
  const date = start.slice(0, 10)
  return {
    key: `${id}::${date}`,
    event,
    start: parseLocal(start),
    end: parseLocal(end),
    allDay: false,
    isRecurring: false,
    date,
  }
}

/**
 * MonthView is volledig gestuurd; de app houdt anker en selectie bij. Deze
 * harnas doet hetzelfde, zodat PageUp/PageDown ook echt van maand wisselen.
 */
function Harness({
  onCreateAt = vi.fn(),
  onOpenOccurrence = vi.fn(),
  occurrences = [],
}: {
  onCreateAt?: (date: Date) => void
  onOpenOccurrence?: (occurrence: Occurrence) => void
  occurrences?: Occurrence[]
}): JSX.Element {
  const [selected, setSelected] = useState(() => parseLocal('2026-09-16'))
  return (
    <MonthView
      anchor={startOfMonth(selected)}
      occurrences={occurrences}
      categories={CATEGORIES}
      selectedDate={selected}
      onSelectDate={setSelected}
      onOpenOccurrence={onOpenOccurrence}
      onCreateAt={onCreateAt}
    />
  )
}

function cell(iso: string): HTMLElement {
  const node = document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${iso}"]`)
  expect(node, `dagcel ${iso} ontbreekt`).not.toBeNull()
  return node as HTMLElement
}

describe('MonthView — raster en roving tabindex', () => {
  it('rendert zes weekrijen van zeven dagen met weeknummers', () => {
    render(<Harness />)
    expect(screen.getByRole('grid', { name: 'Maandkalender' })).toBeInTheDocument()
    expect(document.querySelectorAll('[role="gridcell"]')).toHaveLength(42)
    expect(screen.getByRole('rowheader', { name: 'Week 36' })).toBeInTheDocument()
  })

  it('geeft precies één dagcel tabIndex 0, namelijk de geselecteerde dag', () => {
    render(<Harness />)
    const reachable = [...document.querySelectorAll<HTMLElement>('[role="gridcell"]')].filter(
      (node) => node.tabIndex === 0,
    )
    expect(reachable).toHaveLength(1)
    expect(reachable[0]?.dataset['date']).toBe('2026-09-16')
  })

  it('geeft elke dagcel een naam met de dag en het aantal evenementen', () => {
    render(<Harness />)
    expect(cell('2026-09-16')).toHaveAccessibleName('woensdag 16 september 2026, geen evenementen')
  })

  it('houdt het hele raster op één tabstop: chips staan buiten de tabvolgorde', () => {
    render(
      <Harness
        occurrences={[
          makeOccurrence('e1', 'Standup', '2026-09-16T09:00', '2026-09-16T09:15'),
          makeOccurrence('e2', 'Review', '2026-09-16T10:00', '2026-09-16T11:00'),
          makeOccurrence('e3', 'Lunch', '2026-09-16T12:00', '2026-09-16T13:00'),
          makeOccurrence('e4', 'Retro', '2026-09-16T15:00', '2026-09-16T16:00'),
        ]}
      />,
    )

    const buttons = [...document.querySelectorAll<HTMLElement>('[role="gridcell"] button')]
    // Drie chips plus de "+1 meer"-knop.
    expect(buttons).toHaveLength(4)
    for (const button of buttons) expect(button.tabIndex).toBe(-1)
  })
})

describe('MonthView — toetsenbordnavigatie', () => {
  it('verplaatst de focus per dag met de pijltjestoetsen', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    cell('2026-09-16').focus()

    await user.keyboard('{ArrowRight}')
    expect(cell('2026-09-17')).toHaveFocus()
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(cell('2026-09-15')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(cell('2026-09-22')).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(cell('2026-09-08')).toHaveFocus()
  })

  it('springt met Home en End naar maandag en zondag van dezelfde week', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    cell('2026-09-16').focus()
    await user.keyboard('{Home}')
    expect(cell('2026-09-14')).toHaveFocus()
    await user.keyboard('{End}')
    expect(cell('2026-09-20')).toHaveFocus()
  })

  it('bladert met PageUp en PageDown een maand terug en vooruit', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    cell('2026-09-16').focus()
    await user.keyboard('{PageUp}')
    expect(cell('2026-08-16')).toHaveFocus()
    await user.keyboard('{PageDown}{PageDown}')
    expect(cell('2026-10-16')).toHaveFocus()
  })

  it('verplaatst de roving tabindex mee met de selectie', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    cell('2026-09-16').focus()
    await user.keyboard('{ArrowRight}')

    expect(cell('2026-09-17').tabIndex).toBe(0)
    expect(cell('2026-09-16').tabIndex).toBe(-1)
    expect(
      [...document.querySelectorAll<HTMLElement>('[role="gridcell"]')].filter(
        (node) => node.tabIndex === 0,
      ),
    ).toHaveLength(1)
  })

  it('opent met Enter of spatie het formulier voor een lege gefocuste dag', async () => {
    const user = userEvent.setup()
    const onCreateAt = vi.fn()
    render(<Harness onCreateAt={onCreateAt} />)

    cell('2026-09-16').focus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')

    expect(onCreateAt).toHaveBeenCalledTimes(2)
    const [first] = onCreateAt.mock.calls[0] as [Date]
    expect(first.getFullYear()).toBe(2026)
    expect(first.getMonth()).toBe(8)
    expect(first.getDate()).toBe(16)
  })

  it('stapt met Enter de cel in wanneer de dag evenementen heeft', async () => {
    const user = userEvent.setup()
    const onCreateAt = vi.fn()
    const onOpenOccurrence = vi.fn()
    render(
      <Harness
        onCreateAt={onCreateAt}
        onOpenOccurrence={onOpenOccurrence}
        occurrences={[makeOccurrence('e1', 'Standup', '2026-09-16T09:00', '2026-09-16T09:15')]}
      />,
    )

    cell('2026-09-16').focus()
    await user.keyboard('{Enter}')

    // Geen leeg "nieuw evenement"-formulier, maar de focus op de eerste chip.
    expect(onCreateAt).not.toHaveBeenCalled()
    const chip = screen.getByRole('button', { name: /Standup/ })
    expect(chip).toHaveFocus()

    // Een tweede Enter opent het bestaande evenement.
    await user.keyboard('{Enter}')
    expect(onOpenOccurrence).toHaveBeenCalledTimes(1)
  })

  it('blijft met de pijltjes navigeren terwijl de focus op een chip staat', async () => {
    const user = userEvent.setup()
    render(
      <Harness occurrences={[makeOccurrence('e1', 'Standup', '2026-09-16T09:00', '2026-09-16T09:15')]} />,
    )

    cell('2026-09-16').focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: /Standup/ })).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(cell('2026-09-17')).toHaveFocus()
  })

  it('brengt Escape de focus van een chip terug naar de dagcel', async () => {
    const user = userEvent.setup()
    render(
      <Harness occurrences={[makeOccurrence('e1', 'Standup', '2026-09-16T09:00', '2026-09-16T09:15')]} />,
    )

    cell('2026-09-16').focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{Escape}')
    expect(cell('2026-09-16')).toHaveFocus()
  })

  it('laat een onbekende toets het raster ongemoeid', async () => {
    const user = userEvent.setup()
    const onCreateAt = vi.fn()
    render(<Harness onCreateAt={onCreateAt} />)

    cell('2026-09-16').focus()
    await user.keyboard('x')

    expect(cell('2026-09-16')).toHaveFocus()
    expect(onCreateAt).not.toHaveBeenCalled()
  })
})

describe('MonthView — overloopklep en lege staat', () => {
  const drukkeDag: Occurrence[] = [
    makeOccurrence('e1', 'Standup', '2026-09-16T09:00', '2026-09-16T09:15'),
    makeOccurrence('e2', 'Review', '2026-09-16T10:00', '2026-09-16T11:00'),
    makeOccurrence('e3', 'Lunch', '2026-09-16T12:00', '2026-09-16T13:00'),
    makeOccurrence('e4', 'Retro', '2026-09-16T15:00', '2026-09-16T16:00'),
    makeOccurrence('e5', 'Borrel', '2026-09-16T17:00', '2026-09-16T18:00'),
  ]

  it('toont maximaal drie chips en een knop naar de rest', () => {
    render(<Harness occurrences={drukkeDag} />)

    const dag = cell('2026-09-16')
    expect(dag.querySelectorAll('.event-chip')).toHaveLength(3)
    expect(
      screen.getByRole('button', { name: 'Nog 2 evenementen op 16 september tonen' }),
    ).toBeInTheDocument()
  })

  it('maakt met "+N meer" de verborgen evenementen alsnog bereikbaar', async () => {
    const user = userEvent.setup()
    render(<Harness occurrences={drukkeDag} />)

    await user.click(screen.getByRole('button', { name: 'Nog 2 evenementen op 16 september tonen' }))

    const dag = cell('2026-09-16')
    expect(dag.querySelectorAll('.event-chip')).toHaveLength(5)
    expect(screen.getByRole('button', { name: /Borrel/ })).toBeInTheDocument()

    // En weer inklappen.
    const minder = screen.getByRole('button', { name: 'Minder evenementen op 16 september tonen' })
    expect(minder).toHaveAttribute('aria-expanded', 'true')
    await user.click(minder)
    expect(cell('2026-09-16').querySelectorAll('.event-chip')).toHaveLength(3)
  })

  it('meldt in het raster zelf dat er niets te zien is', () => {
    render(<Harness />)
    expect(screen.getByRole('status')).toHaveTextContent('Geen evenementen gevonden in deze maand.')
  })

  it('toont die melding niet zodra er wel evenementen zijn', () => {
    render(<Harness occurrences={drukkeDag} />)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
