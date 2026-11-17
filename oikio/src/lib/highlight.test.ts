import { tokenizeCode, tokenizeJson } from './highlight'

describe('tokenizeJson', () => {
  it('separates keys from string values', () => {
    const tokens = tokenizeJson('  "status": "ready",')
    expect(tokens.find((t) => t.kind === 'key')?.text).toBe('"status"')
    expect(tokens.find((t) => t.kind === 'string')?.text).toBe('"ready"')
  })

  it('recognises numbers and booleans', () => {
    const kinds = tokenizeJson('"a": 12.5, "b": true').map((t) => t.kind)
    expect(kinds).toContain('number')
    expect(kinds).toContain('bool')
  })

  it('round-trips the original text', () => {
    const line = '    "url": "https://x.oikio.app", // keep'
    expect(
      tokenizeJson(line)
        .map((t) => t.text)
        .join(''),
    ).toBe(line)
  })
})

describe('tokenizeCode', () => {
  it('finds comments, keywords, strings and tags', () => {
    const kinds = new Set(tokenizeCode(`import { Hero } from '@/components/Hero' // hi`).map((t) => t.kind))
    expect(kinds).toEqual(new Set(['keyword', 'punct', 'plain', 'string', 'comment']))
    expect(tokenizeCode('<ProductGrid items={x} />').some((t) => t.kind === 'tag')).toBe(true)
  })

  it('round-trips the original text', () => {
    const line = `  return <Hero headline="Hi" cta={cta(3)} />`
    expect(
      tokenizeCode(line)
        .map((t) => t.text)
        .join(''),
    ).toBe(line)
  })
})
