import {
  canGenerate,
  consumeGeneration,
  initialEntitlement,
  remainingGenerations,
  restoreEntitlement,
  rollDay,
  setTier,
} from './entitlement'

const monday = new Date(2026, 9, 5, 10, 0)
const tuesday = new Date(2026, 9, 6, 10, 0)

describe('entitlement', () => {
  it('starts on Freemium with the full daily allowance', () => {
    const s = initialEntitlement(monday)
    expect(s).toMatchObject({ tier: 'freemium', used: 0, day: '2026-10-05' })
    expect(remainingGenerations(s)).toBe(5)
  })

  it('stops generating after the limit is used', () => {
    let s = initialEntitlement(monday)
    for (let i = 0; i < 5; i++) s = consumeGeneration(s)
    expect(remainingGenerations(s)).toBe(0)
    expect(canGenerate(s)).toBe(false)
  })

  it('never counts or limits Pro', () => {
    let s = setTier(initialEntitlement(monday), 'pro')
    s = consumeGeneration(s)
    expect(s.used).toBe(0)
    expect(remainingGenerations(s)).toBeNull()
    expect(canGenerate(s)).toBe(true)
  })

  it('resets the counter on a new day', () => {
    const used = { ...initialEntitlement(monday), used: 5 }
    expect(rollDay(used, monday).used).toBe(5)
    expect(rollDay(used, tuesday)).toMatchObject({ used: 0, day: '2026-10-06' })
  })

  it('restores saved state and ignores garbage', () => {
    const saved = JSON.stringify({ tier: 'pro', used: 3, day: '2026-10-05' })
    expect(restoreEntitlement(saved, monday)).toMatchObject({ tier: 'pro', used: 3 })
    expect(restoreEntitlement('{not json', monday)).toEqual(initialEntitlement(monday))
    expect(restoreEntitlement(null, monday)).toEqual(initialEntitlement(monday))
    expect(restoreEntitlement(JSON.stringify({ tier: 'admin', used: -4, day: 7 }), monday)).toMatchObject({
      tier: 'freemium',
      used: 0,
    })
  })
})
