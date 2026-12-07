// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { JsonArraySplitter, JsonShapeError } from './json-array'

const encode = (s: string) => new TextEncoder().encode(s)
const decode = (b: Uint8Array) => new TextDecoder().decode(b)

/** Split `json` fed in chunks of `size` bytes; returns the parsed elements. */
function split(json: string | Uint8Array, size: number, max = 1 << 20): unknown[] {
  const bytes = typeof json === 'string' ? encode(json) : json
  const s = new JsonArraySplitter(max)
  const out: unknown[] = []
  for (let i = 0; i < bytes.length; i += size)
    s.push(bytes.subarray(i, i + size), (b) => out.push(JSON.parse(decode(b))))
  s.end()
  return out
}

function reason(json: string, max?: number): string {
  try {
    split(json, 5, max)
    return 'ok'
  } catch (e) {
    return e instanceof JsonShapeError ? e.reason : 'other'
  }
}

describe('JsonArraySplitter', () => {
  const elements = [
    { id: 'a', text: 'braces { } [ ] and "quotes" and \\ backslashes \\"', n: [1, [2, { x: 3 }]] },
    { id: 'b', text: '多位元組文字與表情 🙏 都要完整', mapping: { k: { children: [] } } },
    { id: 'c', empty: {}, list: [], s: '}]' },
  ]
  const json = `\n  ${JSON.stringify(elements, null, 2)}\n`

  for (const size of [1, 2, 3, 7, 64, 1 << 20]) {
    it(`yields every element whole with ${size}-byte chunks`, () => {
      expect(split(json, size)).toEqual(elements)
    })
  }

  it('skips a byte order mark and accepts an empty array', () => {
    const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...encode('[{"a":1}]')])
    expect(split(bom, 2)).toEqual([{ a: 1 }])
    expect(split(' [ ] ', 1)).toEqual([])
  })

  it('names what is wrong with the input', () => {
    expect(reason('{"mapping": {}}')).toBe('not-array')
    expect(reason('')).toBe('not-array')
    expect(reason('[1, 2]')).toBe('not-object')
    expect(reason('[{"a": 1}, "x"]')).toBe('not-object')
    expect(reason('[{"a": 1}, {"b": "cut')).toBe('truncated')
    expect(reason('[{"a": 1}')).toBe('truncated')
    expect(reason('[{"a": 1}] x')).toBe('trailing')
    expect(reason('[{"a": "0123456789"}]', 10)).toBe('too-large')
  })
})
