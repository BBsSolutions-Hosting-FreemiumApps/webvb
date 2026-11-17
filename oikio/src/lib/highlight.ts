export type TokenKind = 'key' | 'string' | 'number' | 'bool' | 'punct' | 'comment' | 'keyword' | 'tag' | 'fn' | 'plain'

export interface Token {
  kind: TokenKind
  text: string
}

/** Minimal tokenizers. Enough for readable previews without shipping a highlighter. */

const JSON_RE = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])|(\s+)|(.)/g

export function tokenizeJson(line: string): Token[] {
  const tokens: Token[] = []
  for (const m of line.matchAll(JSON_RE)) {
    const [, str, colon, num, bool, punct, space, other] = m
    if (str !== undefined) {
      tokens.push({ kind: colon ? 'key' : 'string', text: str })
      if (colon) tokens.push({ kind: 'punct', text: colon })
    } else if (num !== undefined) tokens.push({ kind: 'number', text: num })
    else if (bool !== undefined) tokens.push({ kind: 'bool', text: bool })
    else if (punct !== undefined) tokens.push({ kind: 'punct', text: punct })
    else tokens.push({ kind: 'plain', text: space ?? other ?? '' })
  }
  return tokens
}

const KEYWORDS = 'const|let|return|import|from|export|default|function|type|interface|await|async|if|else|new|null|true|false'
const CODE_RE = new RegExp(
  [
    '(\\/\\/.*$)', // 1 comment
    '("(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'|`(?:\\\\.|[^`\\\\])*`)', // 2 string
    `\\b(${KEYWORDS})\\b`, // 3 keyword
    '(<\\/?[A-Za-z][A-Za-z0-9.]*)', // 4 tag open
    '(\\b\\d+(?:\\.\\d+)?\\b)', // 5 number
    '([A-Za-z_$][\\w$]*)(?=\\()', // 6 function call
    '(\\s+)', // 7 whitespace
    '(.)', // 8 anything else
  ].join('|'),
  'g',
)

export function tokenizeCode(line: string): Token[] {
  const tokens: Token[] = []
  for (const m of line.matchAll(CODE_RE)) {
    const [, comment, str, kw, tag, num, fn, space, other] = m
    if (comment !== undefined) tokens.push({ kind: 'comment', text: comment })
    else if (str !== undefined) tokens.push({ kind: 'string', text: str })
    else if (kw !== undefined) tokens.push({ kind: 'keyword', text: kw })
    else if (tag !== undefined) tokens.push({ kind: 'tag', text: tag })
    else if (num !== undefined) tokens.push({ kind: 'number', text: num })
    else if (fn !== undefined) tokens.push({ kind: 'fn', text: fn })
    else if (space !== undefined) tokens.push({ kind: 'plain', text: space })
    else tokens.push({ kind: /[{}()[\];,.<>/=]/.test(other ?? '') ? 'punct' : 'plain', text: other ?? '' })
  }
  return tokens
}
