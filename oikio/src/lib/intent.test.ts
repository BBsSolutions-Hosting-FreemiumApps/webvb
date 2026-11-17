import { classifyIntent } from './intent'

describe('classifyIntent', () => {
  it.each([
    ['Generate a webshop with AI', 'webdesign'],
    ['Setup hosting architecture', 'hosting'],
    ['Draft email campaign', 'email'],
    ['Build an AI support agent for a plant shop', 'ai'],
    ['Set up hosting architecture for a Next.js shop with a European audience', 'hosting'],
    ['Generate a webshop with AI for a small-batch coffee roaster', 'webdesign'],
    ['Write a newsletter for our spring sale', 'email'],
    ['Create a chatbot that answers shipping questions', 'ai'],
  ] as const)('routes "%s" to %s', (prompt, expected) => {
    expect(classifyIntent(prompt)).toBe(expected)
  })

  it('falls back to webdesign for empty or unrecognised prompts', () => {
    expect(classifyIntent('')).toBe('webdesign')
    expect(classifyIntent('asdf qwerty')).toBe('webdesign')
  })
})
