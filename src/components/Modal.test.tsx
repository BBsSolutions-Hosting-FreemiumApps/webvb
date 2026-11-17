/**
 * Modal draagt de meest foutgevoelige logica van de app: een stapel zodat alleen
 * de bovenste dialoog op Escape reageert, een Tab/Shift+Tab-trap die rondloopt,
 * een getelde scroll-lock, focusherstel naar de trigger en een overlay-klik die
 * niet mag sluiten als de muisdruk binnen het paneel begon. Deze tests leggen
 * dat gedrag vast: een wijziging in `FOCUSABLE_SELECTOR` of in de volgorde van
 * de effecten laat ze vallen in plaats van stil de toetsenbordbediening te
 * slopen.
 */

import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Modal } from './Modal'

afterEach(cleanup)

function Harness({ onClose }: { onClose?: () => void }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Openen
      </button>
      <Modal
        open={open}
        title="Testvenster"
        onClose={() => {
          setOpen(false)
          onClose?.()
        }}
        footer={<button type="button">Opslaan</button>}
      >
        <input aria-label="Veld een" />
        <input aria-label="Veld twee" />
      </Modal>
    </>
  )
}

describe('Modal — toegankelijkheid', () => {
  it('rendert niets zolang open false is', () => {
    render(
      <Modal open={false} title="Testvenster" onClose={vi.fn()}>
        <p>inhoud</p>
      </Modal>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('is een echte modal met een gekoppelde titel', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Openen' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleName('Testvenster')
  })

  it('legt de focus bij het eerste veld en laat Tab rondlopen binnen het paneel', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Openen' }))

    const sluiten = screen.getByRole('button', { name: 'Sluiten' })
    const een = screen.getByLabelText('Veld een')
    const twee = screen.getByLabelText('Veld twee')
    const opslaan = screen.getByRole('button', { name: 'Opslaan' })

    await waitFor(() => expect(sluiten).toHaveFocus())

    await user.tab()
    expect(een).toHaveFocus()
    await user.tab()
    expect(twee).toHaveFocus()
    await user.tab()
    expect(opslaan).toHaveFocus()

    // Voorbij het laatste element springt de focus terug naar het eerste.
    await user.tab()
    expect(sluiten).toHaveFocus()

    // En Shift+Tab loopt vanaf het eerste element naar het laatste.
    await user.tab({ shift: true })
    expect(opslaan).toHaveFocus()
  })

  it('sluit met Escape en geeft de focus terug aan de trigger', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)

    const trigger = screen.getByRole('button', { name: 'Openen' })
    await user.click(trigger)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(trigger).toHaveFocus()
  })

  it('sluit bij een klik op de overlay, maar niet bij een klik in het paneel', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Openen' }))

    await user.click(screen.getByRole('dialog'))
    expect(onClose).not.toHaveBeenCalled()

    const overlay = document.querySelector('.modal-overlay')
    expect(overlay).not.toBeNull()
    if (overlay !== null) await user.click(overlay)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('vergrendelt het scrollen van de body zolang hij open staat', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    expect(document.body.style.overflow).not.toBe('hidden')
    await user.click(screen.getByRole('button', { name: 'Openen' }))
    expect(document.body.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.body.style.overflow).not.toBe('hidden'))
  })

  it('schermt de achtergrond af met inert en geeft hem daarna terug', async () => {
    const user = userEvent.setup()
    const { baseElement } = render(<Harness />)

    // De rendercontainer van de test is een gewoon kind van document.body en
    // staat dus voor de dialoog: precies wat afgeschermd moet worden.
    const background = baseElement.firstElementChild
    expect(background).not.toBeNull()
    expect(background).not.toHaveAttribute('inert')

    await user.click(screen.getByRole('button', { name: 'Openen' }))
    expect(background).toHaveAttribute('inert')
    expect(background).toHaveAttribute('aria-hidden', 'true')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(background).not.toHaveAttribute('inert'))
    expect(background).not.toHaveAttribute('aria-hidden')
  })

  it('laat alleen de bovenste dialoog op Escape reageren', async () => {
    const user = userEvent.setup()
    const onCloseOuter = vi.fn()
    const onCloseInner = vi.fn()

    render(
      <>
        <Modal open title="Buitenste" onClose={onCloseOuter}>
          <input aria-label="Buitenveld" />
        </Modal>
        <Modal open title="Binnenste" onClose={onCloseInner}>
          <input aria-label="Binnenveld" />
        </Modal>
      </>,
    )

    await user.keyboard('{Escape}')

    expect(onCloseInner).toHaveBeenCalledTimes(1)
    expect(onCloseOuter).not.toHaveBeenCalled()
  })
})
