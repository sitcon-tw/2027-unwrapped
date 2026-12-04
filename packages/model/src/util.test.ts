import { createHash, createHmac } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { repoHash } from '../fixtures/repo-hash'
import {
  byHour,
  dayToIso,
  hmacSha256,
  permille,
  repoHashSync,
  seededShuffle,
  sha256,
  toLocal,
} from './util'

const enc = new TextEncoder()
const hex = (b: Uint8Array): string => Buffer.from(b).toString('hex')

describe('sync SHA-256 / HMAC', () => {
  it('matches node:crypto for lengths around the block boundaries', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 200]) {
      const data = new Uint8Array(n).map((_, i) => (i * 31 + 7) & 255)
      expect(hex(sha256(data))).toBe(createHash('sha256').update(data).digest('hex'))
      const key = new Uint8Array(n % 90).map((_, i) => i)
      expect(hex(hmacSha256(key, data))).toBe(createHmac('sha256', key).update(data).digest('hex'))
    }
  })
  it('repoHashSync equals the WebCrypto reference (payload.md "Repo hash")', async () => {
    for (const [nonce, id] of [
      [42130613, 'nat1an/unwrapped-demo'],
      [0, 'Owner/Name'],
      [4294967295, 'local:0123abcd'],
    ] as const)
      expect(repoHashSync(nonce, id)).toBe(await repoHash(nonce, id))
  })
  it('lower-cases the identity', () => {
    expect(repoHashSync(7, 'A/B')).toBe(repoHashSync(7, 'a/b'))
    expect(hex(sha256(enc.encode('abc')))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })
})

describe('time and ratios', () => {
  it('resolves a stamp in its own offset', () => {
    // 2026-01-02 01:13 +08:00 (full fixture first commit)
    expect(toLocal([1767287580, 480])).toEqual({
      at: 1767287580,
      offset: 480,
      date: '2026-01-02',
      hour: 1,
      minute: 13,
    })
    // same instant seen from UTC-5 is the previous day
    expect(toLocal([1767287580, -300])?.date).toBe('2026-01-01')
    expect(toLocal(null)).toBeNull()
  })
  it('converts days since epoch', () => {
    expect(dayToIso(20454)).toBe('2026-01-01')
  })
  it('permille clamps and guards zero', () => {
    expect(permille(1, 3)).toBe(333)
    expect(permille(5, 0)).toBe(0)
    expect(permille(5, 1)).toBe(1000)
  })
  it('byHour folds a 24x7 histogram', () => {
    const hw = Array.from({ length: 168 }, (_, i) => (i % 24 === 3 ? 1 : 0))
    expect(byHour(hw)[3]).toBe(7)
  })
  it('seededShuffle is deterministic and a permutation', () => {
    const a = seededShuffle([1, 2, 3, 4, 5, 6], 99)
    expect(seededShuffle([1, 2, 3, 4, 5, 6], 99)).toEqual(a)
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })
})
