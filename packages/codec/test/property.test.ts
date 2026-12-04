// Property tests: every valid payload survives encode -> decode, on both compression back ends,
// and no input makes the decoder throw.

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { decode as decodeWeb, encode as encodeWeb } from '../src/browser'
import { decodeCbor, encodeCbor, type CborValue } from '../src/cbor'
import { decodeSync, encodeSync } from '../src/node'
import { validatePayloadV1 } from '../src/validate'
import { payloadArb } from './arbitrary'

// Capped so the suite stays quick on a shared machine.
const RUNS = { numRuns: 150 }

describe('property: payload round trip', () => {
  it('the arbitrary only makes valid payloads', () => {
    fc.assert(
      fc.property(payloadArb, (p) => {
        expect(validatePayloadV1(p)).toEqual([])
      }),
      RUNS,
    )
  })

  it('Node encode -> Node decode returns the same payload', () => {
    fc.assert(
      fc.property(payloadArb, (p) => {
        const s = encodeSync(p)
        expect(s).toMatch(/^SC42\.1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{6}$/)
        expect(decodeSync(s)).toEqual({ ok: true, version: 1, framed: s, payload: p })
        // Deterministic: the same payload always gives the same string.
        expect(encodeSync(structuredClone(p))).toBe(s)
      }),
      RUNS,
    )
  })

  it('Compression Streams encode <-> Node decode, both directions', async () => {
    await fc.assert(
      fc.asyncProperty(payloadArb, async (p) => {
        const web = await encodeWeb(p)
        expect(decodeSync(web)).toMatchObject({ ok: true, payload: p })
        expect(await decodeWeb(encodeSync(p))).toMatchObject({ ok: true, payload: p })
      }),
      { numRuns: 50 },
    )
  })
})

const cborValue: fc.Arbitrary<CborValue> = fc.letrec<{ v: CborValue }>((tie) => ({
  v: fc.oneof(
    { depthSize: 'small' },
    fc.maxSafeInteger(),
    fc.integer(),
    fc.boolean(),
    fc.constant(null),
    fc.string({ unit: 'grapheme' }),
    fc.uint8Array({ maxLength: 40 }),
    fc.array(tie('v'), { maxLength: 5 }),
    fc
      .array(fc.tuple(fc.oneof(fc.nat(30), fc.maxSafeNat()), tie('v')), { maxLength: 5 })
      .map((es) => Object.fromEntries(es.map(([k, x]) => [String(k), x]))),
  ),
})).v

describe('property: CBOR', () => {
  it('decode(encode(x)) = x and encode is canonical', () => {
    fc.assert(
      fc.property(cborValue, (v) => {
        const b = encodeCbor(v)
        const back = decodeCbor(b)
        expect(back).toEqual(v)
        expect(encodeCbor(back)).toEqual(b)
      }),
      { numRuns: 500 },
    )
  })

  it('decodeCbor only ever throws CborDecodeError on random bytes', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 64 }), (b) => {
        try {
          const v = decodeCbor(b)
          // Anything accepted must be the canonical encoding of what it decoded to.
          expect(encodeCbor(v)).toEqual(b)
        } catch (e) {
          expect((e as Error).name).toBe('CborDecodeError')
        }
      }),
      { numRuns: 2000 },
    )
  })
})

describe('property: decode never throws', () => {
  it('arbitrary text', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 300 }), (t) => {
        expect(decodeSync(t).ok).toBe(false)
        expect(decodeSync(`SC42.1.${t}`).ok).toBe(false)
      }),
      { numRuns: 1000 },
    )
  })
})
