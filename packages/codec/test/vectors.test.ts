// Golden vectors: each A0 fixture must encode to exactly the string in test/vectors/<role>.json
// and that string must decode back to the fixture. Regenerate after an intended format change:
//   SC42_UPDATE_VECTORS=1 pnpm --filter @unwrapped/codec exec vitest run test/vectors.test.ts
// on Node 24 (.nvmrc): the exact strings depend on the zlib that Node ships.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { format, resolveConfig } from 'prettier'
import { describe, expect, it } from 'vitest'

import { decodeSync, deflateRawNode, encodeCbor, encodeSync } from '../src/node'
import { loadFixture, ROLES, VECTORS, type Vector } from './fixtures'

const update = process.env.SC42_UPDATE_VECTORS === '1'

function build(role: (typeof ROLES)[number]): Vector {
  const payload = loadFixture(role)
  if (payload === null)
    return { role, string: null, length: null, cborBytes: null, deflatedBytes: null, payload }
  const cbor = encodeCbor(payload)
  const string = encodeSync(payload)
  return {
    role,
    string,
    length: string.length,
    cborBytes: cbor.length,
    deflatedBytes: deflateRawNode(cbor).length,
    payload,
  }
}

describe('golden vectors', () => {
  for (const role of ROLES) {
    it(`${role}: fixture encodes to the stored string and back`, async () => {
      const file = join(VECTORS, `${role}.json`)
      const fresh = build(role)
      // Written the way Prettier formats it, so `format:check` and CI's regenerate-and-diff agree.
      if (update) {
        const options = { ...(await resolveConfig(file)), filepath: file }
        writeFileSync(file, await format(JSON.stringify(fresh), options))
      }
      expect(existsSync(file)).toBe(true)
      const stored = JSON.parse(readFileSync(file, 'utf8')) as Vector
      expect(fresh).toEqual(stored)
      if (stored.string === null) {
        expect(stored.payload).toBeNull()
        expect(() => encodeSync(null as never)).toThrow()
        return
      }
      const decoded = decodeSync(stored.string)
      expect(decoded).toEqual({
        ok: true,
        version: 1,
        framed: stored.string,
        payload: stored.payload,
      })
    })
  }

  // PLAN.md estimated ~1,300 characters (CBOR 1,257 B -> deflate 982 B) on an earlier trial
  // payload. The A0 `full` fixture measures 1,840 (CBOR 1,725 B -> deflate 1,369 B): the schema
  // grew (half hours, weekly, streak start, collect time) and the fixture's 168-cell histograms
  // carry multi-byte counts. That is +41.5%, outside the ±15% band; reported to the coordinator.
  // This guards against regressions instead. The story rework (month lines, top-repo stats and
  // two masked quotes of up to 60 graphemes each) took full from 1,830 to 2,192; it stays under
  // 30% of the 8,000 limit. Vectors are generated with the zlib bundled in Node 24 (.nvmrc), as
  // in CI: there full is 2,249. Another zlib (e.g. Homebrew Node linked to macOS zlib 1.2.12)
  // deflates to different bytes, so regenerate on Node 24 only.
  it('full stays within its size budget', () => {
    const v = JSON.parse(readFileSync(join(VECTORS, 'full.json'), 'utf8')) as Vector
    expect(v.length).toBe(2249)
    expect(v.length).toBeLessThanOrEqual(2400)
  })
})
