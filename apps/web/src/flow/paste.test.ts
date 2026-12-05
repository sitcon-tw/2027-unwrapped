import { deflateRawSync } from 'node:zlib'

import {
  encode,
  frame,
  MetaKey,
  type Payload,
  PayloadKey,
  SemanticKey,
  toBase64Url,
} from '@unwrapped/codec'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { describe, expect, it } from 'vitest'

import full from '../../../../packages/codec/test/vectors/full.json' with { type: 'json' }
import { checkPaste, ERROR_COPY, errorText, readDroppedFile } from './paste'
import { GOLDEN } from './vectors.test-helper'

const fullPayload = full.payload as unknown as Payload
const nonceOf = (p: Payload) => p[PayloadKey.meta][MetaKey.nonce]

/** Flip one character in the data part, keeping the alphabet. */
function corrupt(s: string): string {
  const i = 20
  return s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1)
}

describe('checkPaste', () => {
  it('decodes the golden strings', async () => {
    for (const s of Object.values(GOLDEN)) {
      const r = await checkPaste(s, null)
      expect(r.kind).toBe('ok')
    }
  })

  it('accepts the string inside chat noise, with line breaks', async () => {
    const noisy = `here you go:\n> ${GOLDEN.full.slice(0, 50)}\n${GOLDEN.full.slice(50)}\nbye`
    expect((await checkPaste(noisy, null)).kind).toBe('ok')
  })

  it('maps every codec failure to its own state', async () => {
    const err = async (text: string) => {
      const r = await checkPaste(text, null)
      return r.kind === 'error' ? r.error : r.kind
    }
    expect(await err('')).toBe('empty')
    expect(await err('hello')).toBe('not_found')
    expect(await err(corrupt(GOLDEN.full))).toBe('crc_mismatch')
    expect(await err(`SC42.1.${'A'.repeat(9000)}.AAAAAA`)).toBe('too_long')
    expect(await err(frame(9, 'AAAA'))).toBe('unknown_version')
    expect(await err(frame(1, 'AAAA'))).toBe('cbor_invalid')
    // Valid deflate of valid canonical CBOR that is not a payload: schema_invalid.
    const cborEmptyMap = new Uint8Array([0xa0])
    const deflated = new Uint8Array(deflateRawSync(cborEmptyMap))
    expect(await err(frame(1, toBase64Url(deflated)))).toBe('schema_invalid')
  })

  it('refuses a verdict that carries a secret, even with a valid CRC', async () => {
    const semantic = fullPayload[PayloadKey.semantic]!
    const poisoned: Payload = {
      ...fullPayload,
      [PayloadKey.semantic]: {
        ...semantic,
        [SemanticKey.verdicts]: [
          'ghp_' + 'a'.repeat(30),
          ...semantic[SemanticKey.verdicts].slice(1),
        ],
      },
    }
    const s = await encode(poisoned)
    const r = await checkPaste(s, null)
    expect(r).toEqual({ kind: 'error', error: 'secret' })
  })

  it('only warns on a nonce mismatch', async () => {
    const nonce = nonceOf(fullPayload)
    const same = await checkPaste(GOLDEN.full, nonce)
    const other = await checkPaste(GOLDEN.full, nonce + 1)
    expect(same).toMatchObject({ kind: 'ok', nonceMismatch: false })
    expect(other).toMatchObject({ kind: 'ok', nonceMismatch: true })
  })
})

describe('error copy', () => {
  it('has a line for every failure kind', () => {
    for (const [kind, key] of Object.entries(ERROR_COPY)) {
      expect(flowCopy[key].text.length, kind).toBeGreaterThan(0)
    }
    expect(errorText('crc_mismatch')).toBe(flowCopy.errChecksum.text)
    expect(errorText('secret')).toBe(flowCopy.errSecret.text)
  })
})

describe('readDroppedFile', () => {
  it('reads a dropped sc42.txt and refuses big files', async () => {
    expect(await readDroppedFile(new File([GOLDEN.full + '\n'], 'sc42.txt'))).toBe(
      GOLDEN.full + '\n',
    )
    expect(await readDroppedFile(new File(['x'.repeat(70_000)], 'big.txt'))).toBeNull()
    expect(await readDroppedFile(undefined)).toBeNull()
  })
})
