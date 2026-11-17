import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { createMockServices } from '../services/mock'
import { ENTITLEMENT_KEY, dayKey } from '../state/entitlement'
import type { KeyValueStore } from '../lib/storage'

function memoryStore(seed: Record<string, string> = {}): KeyValueStore {
  const map = new Map(Object.entries(seed))
  return {
    get: (k) => map.get(k) ?? null,
    set: (k, v) => void map.set(k, v),
    remove: (k) => void map.delete(k),
  }
}

const setup = (store = memoryStore()) => {
  const user = userEvent.setup()
  render(<App services={createMockServices({ speed: 0 })} store={store} />)
  return { user, store }
}

const promptBox = () => screen.getByLabelText(/describe what you want oikio to build/i)

async function generate(user: ReturnType<typeof userEvent.setup>, prompt: string) {
  await user.clear(promptBox())
  await user.type(promptBox(), prompt)
  await user.click(screen.getByRole('button', { name: /^generate/i }))
}

describe('Oikio app', () => {
  it('opens on a finished example and the Freemium allowance', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Oikio: The Infinite Sandbox.')
    // Flagged as an example in both the preview bar and the run log.
    expect(screen.getAllByText('Example')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /5 of 5 generations left/i })).toBeInTheDocument()
  })

  it('generates a hosting deployment, shows its JSON and spends one generation', async () => {
    const { user } = setup()
    await generate(user, 'Setup hosting architecture')
    expect(await screen.findByText('Deployment ready')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /deployment response/i })).toHaveTextContent('"status": "provisioned"')
    expect(screen.getByRole('button', { name: /4 of 5 generations left/i })).toBeInTheDocument()
  })

  it('locks anti-gravity compute behind Pro and opens the upgrade sheet instead', async () => {
    const { user } = setup()
    await generate(user, 'Setup hosting architecture')
    await screen.findByText('Deployment ready')
    await user.click(screen.getByRole('switch', { name: /anti-gravity compute/i }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/that setting is part of pro/i)).toBeInTheDocument()
  })

  it('lets the preview be used: cart in the storefront, chat with the agent', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /add ceramic pour-over to cart/i }))
    expect(screen.getByRole('button', { name: /cart, 1 items/i })).toBeInTheDocument()

    await generate(user, 'Build an AI support agent')
    await screen.findByText(/hi, i'm aria/i)
    await user.click(screen.getByRole('button', { name: /where is my order/i }))
    expect(await screen.findByText(/#48213/, undefined, { timeout: 3000 })).toBeInTheDocument()
  })

  it('swaps the email copy when the tone changes', async () => {
    const { user } = setup()
    await generate(user, 'Draft email campaign')
    expect(await screen.findByText('Something fresh, just for you.')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Premium' }))
    expect(await screen.findByText('The new collection, by invitation.')).toBeInTheDocument()
  })

  it('replaces Generate with an upgrade prompt once the daily limit is spent', async () => {
    const store = memoryStore({ [ENTITLEMENT_KEY]: JSON.stringify({ tier: 'freemium', used: 5, day: dayKey(new Date()) }) })
    const { user } = setup(store)
    expect(screen.queryByRole('button', { name: /^generate/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /upgrade to continue/i }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/used today's 5 free generations/i)).toBeInTheDocument()
  })

  it('upgrades to Pro, removes the limit, closes on Escape and can switch back', async () => {
    const { user, store } = setup()
    await user.click(screen.getByRole('button', { name: /^upgrade$/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Upgrade to Pro' }))
    expect(await within(dialog).findByText('Welcome to Pro.')).toBeInTheDocument()
    expect(JSON.parse(store.get(ENTITLEMENT_KEY)!).tier).toBe('pro')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /oikio pro plan/i })).toBeInTheDocument()
    expect(screen.getAllByText('Unlimited generations').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: /oikio pro plan/i }))
    await user.click(await screen.findByRole('button', { name: /switch back to freemium/i }))
    expect(await screen.findByRole('button', { name: /generations left today/i })).toBeInTheDocument()
  })

  it('pushes a service into the sandbox from its card', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /premium email infrastructure/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /open in sandbox/i }))
    expect(promptBox()).toHaveValue('Draft an email campaign announcing our spring collection to returning customers')
    expect(screen.getByRole('radio', { name: 'Email' })).toBeChecked()
  })
})
