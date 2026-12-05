// Decoder errors and paste handling, Node back end. The browser suite repeats the risky ones.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'

import { describe, expect, it } from 'vitest'

import { encodeCbor } from '../src/cbor'
import {
  cleanPaste,
  decoders,
  frame,
  frameCompressed,
  FramedTooLongError,
  PayloadInvalidError,
} from '../src/core'
import { decodeSync, deflateRawNode, encodeSync, inflateRawNode } from '../src/node'
import { LIMITS } from '../src/schema'
import { toBase64Url } from '../src/text'
import { VECTORS, type Vector } from './fixtures'

const full = JSON.parse(readFileSync(join(VECTORS, 'full.json'), 'utf8')) as Vector
const S = full.string!
const P = full.payload!

/** Frame arbitrary bytes as if a (buggy or hostile) encoder made them, with a valid CRC. */
const forge = (cbor: Uint8Array, version = 1): string =>
  frame(version, toBase64Url(deflateRawNode(cbor)))
const kind = (text: string): string | undefined => {
  const r = decodeSync(text)
  return r.ok ? undefined : r.error.kind
}

describe('happy path', () => {
  it('decodes the bare string', () => {
    expect(decodeSync(S)).toEqual({ ok: true, version: 1, framed: S, payload: P })
  })

  it('has a decoder registered for version 1 only', () => {
    expect(Object.keys(decoders)).toEqual(['1'])
    expect(decoders[1]?.compression).toBe('deflate-raw')
  })
})

describe('not_found', () => {
  for (const t of ['', '   ', 'hello', 'SC42', 'SC42.', 'sc42.1.abc.defghi', 'SC41.1.abc.defghi']) {
    it(JSON.stringify(t), () => expect(kind(t)).toBe('not_found'))
  }
})

describe('too_long', () => {
  it('rejects a string over 8,000 characters', () => {
    const body = 'A'.repeat(LIMITS.maxFramedChars)
    const s = frame(1, body)
    expect(s.length).toBeGreaterThan(LIMITS.maxFramedChars)
    expect(decodeSync(s)).toEqual({ ok: false, error: { kind: 'too_long', length: s.length } })
  })

  it('accepts exactly 8,000 characters as far as the length check goes', () => {
    const data = 'A'.repeat(LIMITS.maxFramedChars - 'SC42.1.'.length - 7)
    const s = frame(1, data)
    expect(s).toHaveLength(LIMITS.maxFramedChars)
    expect(kind(s)).not.toBe('too_long')
  })

  it('rejects a paste over 1,000,000 characters before scanning it', () => {
    expect(kind(`${' '.repeat(1_000_001)}${S}`)).toBe('too_long')
  })

  it('still finds a short string inside a long paste', () => {
    expect(decodeSync(`${'lorem ipsum '.repeat(2000)}\n${S}\n${'dolor '.repeat(2000)}`).ok).toBe(
      true,
    )
  })

  it('refuses to frame data that would pass the limit', () => {
    // The schema caps every list, so no valid v1 payload gets near 8,000; test the guard itself.
    const incompressible = new Uint8Array(6000).map((_, i) => (i * 2654435761) >>> 24)
    expect(() => frameCompressed(incompressible)).toThrow(FramedTooLongError)
    expect(() => frameCompressed(incompressible.subarray(0, 5000))).not.toThrow()
  })
})

describe('crc_mismatch', () => {
  it('catches every single-character substitution', () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
    let checked = 0
    for (let i = 'SC42.1.'.length; i < S.length; i++) {
      const c = S[i]!
      if (c === '.') continue
      const sub = alphabet[(alphabet.indexOf(c) + 1 + (i % 63)) % 64]!
      expect(kind(S.slice(0, i) + sub + S.slice(i + 1)), `position ${i}`).toBe('crc_mismatch')
      checked++
    }
    expect(checked).toBe(S.length - 'SC42.1.'.length - 1)
  })

  it('catches a dropped character, a truncated tail and a missing checksum', () => {
    expect(kind(S.slice(0, 300) + S.slice(301))).toBe('crc_mismatch')
    expect(kind(S.slice(0, -1))).toBe('crc_mismatch')
    expect(kind(S.slice(0, S.lastIndexOf('.')))).toBe('crc_mismatch')
    expect(kind(S.slice(0, 500))).toBe('crc_mismatch')
  })

  it('catches a changed version digit', () => {
    expect(kind(S.replace('SC42.1.', 'SC42.2.'))).toBe('crc_mismatch')
  })
})

describe('unknown_version', () => {
  it('reports a version with no decoder', () => {
    const s = frame(2, S.split('.')[2]!)
    expect(decodeSync(s)).toEqual({ ok: false, error: { kind: 'unknown_version', version: '2' } })
  })

  it('treats a non-canonical version number as unknown', () => {
    expect(kind(frame('01' as unknown as number, S.split('.')[2]!))).toBe('unknown_version')
    expect(kind(frame(0, S.split('.')[2]!))).toBe('unknown_version')
  })
})

describe('decompress_limit (compression bomb)', () => {
  it('stops a 5 MB bomb that fits in the 8,000-character limit', () => {
    const bomb = deflateRawSync(new Uint8Array(5 * 1024 * 1024), { level: 9 })
    const s = frame(1, toBase64Url(new Uint8Array(bomb)))
    expect(s.length).toBeLessThan(LIMITS.maxFramedChars)
    expect(decodeSync(s)).toEqual({ ok: false, error: { kind: 'decompress_limit' } })
  })

  it('allows exactly 64 KB and refuses one byte more', () => {
    const at = inflateRawNode(deflateRawNode(new Uint8Array(LIMITS.maxInflatedBytes)))
    expect(at.ok).toBe(true)
    const over = inflateRawNode(deflateRawNode(new Uint8Array(LIMITS.maxInflatedBytes + 1)))
    expect(over).toEqual({ ok: false, reason: 'limit' })
  })
})

describe('cbor_invalid', () => {
  it('reports a broken deflate stream', () => {
    const s = frame(1, toBase64Url(new Uint8Array([0xff, 0xff, 0xff, 0xff])))
    expect(decodeSync(s)).toMatchObject({
      ok: false,
      error: { kind: 'cbor_invalid', detail: 'broken deflate-raw stream' },
    })
  })

  it('reports a truncated deflate stream', () => {
    const d = deflateRawNode(encodeCbor(P))
    expect(kind(frame(1, toBase64Url(d.subarray(0, d.length - 10))))).toBe('cbor_invalid')
  })

  it('reports non-canonical base64url', () => {
    expect(decodeSync(frame(1, 'Zh'))).toMatchObject({
      ok: false,
      error: { kind: 'cbor_invalid', detail: 'data is not canonical base64url' },
    })
  })

  it('reports bytes that are not canonical CBOR', () => {
    expect(kind(forge(new Uint8Array([0x18, 0x01])))).toBe('cbor_invalid') // non-shortest
    expect(kind(forge(new Uint8Array([0xfb, 0, 0, 0, 0, 0, 0, 0, 0])))).toBe('cbor_invalid') // float
    expect(kind(forge(new Uint8Array([...encodeCbor(P), 0x00])))).toBe('cbor_invalid') // trailing
  })
})

describe('schema_invalid', () => {
  const mutate = (f: (p: Record<string, Record<string, unknown>>) => void): string => {
    const p = structuredClone(P) as unknown as Record<string, Record<string, unknown>>
    f(p)
    return forge(encodeCbor(p))
  }
  const CASES: [string, (p: Record<string, Record<string, unknown>>) => void, string][] = [
    ['permille out of range', (p) => (p['1']!['10'] = 1001), '/1/10'],
    ['unknown language id', (p) => (p['1']!['7'] = [[9999, 10]]), '/1/7/0/0'],
    ['verdict too long', (p) => ((p['4']!['5'] as string[])[0] = '長'.repeat(41)), '/4/5/0'],
    ['collector text too long', (p) => (p['0']!['0'] = 'x'.repeat(33)), '/0/0'],
    ['retired git key 14', (p) => (p['1']!['14'] = 3), '/1/14'],
    ['missing meta', (p) => delete (p as Record<string, unknown>)['0'], '/0'],
    ['module list disagrees', (p) => delete (p as Record<string, unknown>)['5'], '/0/5'],
    ['histogram does not sum to commits', (p) => ((p['1']!['4'] as number[])[0]! += 1), '/1/4'],
    ['bytes where a map belongs', (p) => (p['1']!['16'] = new Uint8Array(7)), '/1/16'],
    ['text where an int belongs', (p) => (p['1']!['0'] = '1337'), '/1/0'],
    // D3-3: command names are dictionary ids only; typo text comes from the dictionary vocabulary.
    [
      'text command name in the top list',
      (p) => ((p['3']!['1'] as unknown[])[0] = ['acme-deploy', 9120]),
      '/3/1/0/0',
    ],
    ['free-text typo', (p) => ((p['3']!['2'] as unknown[])[0] = ['acmedeploy', 1, 31]), '/3/2/0/0'],
    [
      'vocabulary typo with the wrong intended command',
      (p) => ((p['3']!['2'] as unknown[])[0] = ['gti', 2, 31]),
      '/3/2/0/1',
    ],
  ]
  for (const [why, f, path] of CASES) {
    it(why, () => {
      const r = decodeSync(mutate(f))
      expect(r.ok).toBe(false)
      if (r.ok) return
      expect(r.error.kind).toBe('schema_invalid')
      if (r.error.kind === 'schema_invalid') {
        expect(r.error.path).toBe(path)
        expect(r.error.issues.length).toBeGreaterThan(0)
      }
    })
  }

  it('also guards the encoder', () => {
    const p = structuredClone(P) as unknown as Record<string, Record<string, unknown>>
    p['1']!['10'] = 2000
    expect(() => encodeSync(p as never)).toThrow(PayloadInvalidError)
  })
})

describe('pastes', () => {
  const split = (s: string, every: number, sep: string): string =>
    (s.match(new RegExp(`.{1,${every}}`, 'g')) ?? []).join(sep)
  const ok = (t: string): void => {
    expect(decodeSync(t)).toEqual({ ok: true, version: 1, framed: S, payload: P })
  }

  it('line breaks every 76 characters, CRLF and trailing spaces', () => ok(split(S, 76, ' \r\n')))
  it('zero-width characters, BOM, NBSP and soft hyphens sprinkled in', () => {
    const junk = ['\u200b', '\u200c', '\u200d', '\u2060', '\ufeff', '\u00a0', '\u00ad', '\u3000']
    ok('\ufeff' + [...S].map((c, i) => c + (i % 37 === 0 ? junk[i % junk.length]! : '')).join(''))
  })
  it('tabs and indentation', () => ok(`\t\t${split(S, 100, '\n    ')}\n`))
  it('a fenced code block', () => ok(`Here it is:\n\n\`\`\`\n${S}\n\`\`\`\n\nDone.`))
  it('a fenced block with a language tag and wrapped lines', () =>
    ok(`\`\`\`text\n${split(S, 60, '\n')}\n\`\`\``))
  it('inline code', () => ok(`your string: \`${S}\` (copy all of it)`))
  it('bold and quotes', () => ok(`**${S}**`))
  it('a blockquote spread over several lines', () => ok(`> Result:\n> ${split(S, 80, '\n> ')}\n`))
  it('a nested blockquote', () => ok(`>> ${split(S, 80, '\n>> ')}`))
  it('Markdown-escaped underscores and dashes', () =>
    ok(S.replace(/_/g, '\\_').replace(/-/g, '\\-')))
  it('a chat message with text glued after the checksum', () => ok(`${S}Thanks!`))
  it('a long agent reply with prose on both sides', () =>
    ok(
      `I finished. The summary:\n\n- commits: 1337\n\n${split(S, 120, '\n')}\nThe file is at ~/.sitcon-unwrapped/sc42.txt.`,
    ))
  it('skips an earlier mangled copy and takes the one that checks out', () => {
    const bad = S.slice(0, 100) + (S[100] === 'A' ? 'B' : 'A') + S.slice(101)
    ok(`first try:\n${bad}\nsecond try:\n${S}`)
  })
  it('cleanPaste removes only the noise', () => {
    expect(cleanPaste('> SC42.1.a\\_b\n> c\u200b.d e')).toBe('SC42.1.a_bc.de')
  })
})
