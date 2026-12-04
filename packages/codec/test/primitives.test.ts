// CBOR, base64url and CRC-32 against published vectors, plus the strictness rules.

import { describe, expect, it } from 'vitest'

import { CborEncodeError, decodeCbor, encodeCbor, MAX_DEPTH } from '../src/cbor'
import { crc32, crcText, fromBase64Url, toBase64Url } from '../src/text'

const hex = (s: string): Uint8Array =>
  new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)))
const toHex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

// RFC 8949 Appendix A, restricted to the supported subset.
const RFC_VECTORS: [unknown, string][] = [
  [0, '00'],
  [1, '01'],
  [10, '0a'],
  [23, '17'],
  [24, '1818'],
  [25, '1819'],
  [100, '1864'],
  [1000, '1903e8'],
  [1000000, '1a000f4240'],
  [1000000000000, '1b000000e8d4a51000'],
  [Number.MAX_SAFE_INTEGER, '1b001fffffffffffff'],
  [-1, '20'],
  [-10, '29'],
  [-100, '3863'],
  [-1000, '3903e7'],
  [false, 'f4'],
  [true, 'f5'],
  [null, 'f6'],
  [new Uint8Array([]), '40'],
  [new Uint8Array([1, 2, 3, 4]), '4401020304'],
  ['', '60'],
  ['a', '6161'],
  ['IETF', '6449455446'],
  ['"\\', '62225c'],
  ['ü', '62c3bc'],
  ['水', '63e6b0b4'],
  ['𐅑', '64f0908591'],
  [[], '80'],
  [[1, 2, 3], '83010203'],
  [[1, [2, 3], [4, 5]], '8301820203820405'],
  [
    Array.from({ length: 25 }, (_, i) => i + 1),
    '98190102030405060708090a0b0c0d0e0f101112131415161718181819',
  ],
  [{}, 'a0'],
  [{ 1: 2, 3: 4 }, 'a201020304'],
]

describe('CBOR', () => {
  for (const [value, h] of RFC_VECTORS) {
    it(`encodes and decodes ${h}`, () => {
      expect(toHex(encodeCbor(value))).toBe(h)
      expect(decodeCbor(hex(h))).toEqual(value)
    })
  }

  it('sorts map keys bytewise (numerically for uints) whatever the input order', () => {
    const m = new Map<number, number>([
      [300, 1],
      [24, 2],
      [0, 3],
      [23, 4],
    ])
    expect(toHex(encodeCbor(m))).toBe('a4' + '0003' + '1704' + '181802' + '19012c01')
    expect(encodeCbor({ 300: 1, 24: 2, 0: 3, 23: 4 })).toEqual(encodeCbor(m))
  })

  it('refuses values outside the subset', () => {
    for (const bad of [
      1.5,
      NaN,
      Infinity,
      -0,
      2 ** 53,
      undefined,
      Symbol('x'),
      10n,
      new Date(0),
      { a: 1 },
      { '01': 1 },
      { '-1': 1 },
      '\ud800',
    ]) {
      expect(() => encodeCbor(bad), typeof bad).toThrow(CborEncodeError)
    }
    let deep: unknown = 0
    for (let i = 0; i <= MAX_DEPTH; i++) deep = [deep]
    expect(() => encodeCbor(deep)).toThrow(CborEncodeError)
  })

  const REJECT: [string, string][] = [
    ['1800', 'non-shortest uint (0 in one extra byte)'],
    ['190017', 'non-shortest uint (two bytes)'],
    ['1a0000ffff', 'non-shortest uint (four bytes)'],
    ['1b00000000ffffffff', 'non-shortest uint (eight bytes)'],
    ['1b0020000000000000', 'uint beyond 2^53'],
    ['3b001fffffffffffff', 'nint beyond -2^53'],
    ['5800', 'non-shortest length'],
    ['5f40ff', 'indefinite bytes'],
    ['9fff', 'indefinite array'],
    ['bfff', 'indefinite map'],
    ['a2020101 01'.replace(' ', ''), 'unsorted map keys'],
    ['a201010102', 'duplicate map key'],
    ['a1616101', 'text map key'],
    ['c11a514b67b0', 'tag'],
    ['f97c00', 'half float'],
    ['fb3ff199999999999a', 'double'],
    ['f7', 'undefined'],
    ['f0', 'simple value'],
    ['62c328', 'invalid UTF-8'],
    ['0101', 'trailing bytes'],
    ['83 01 02'.replace(/ /g, ''), 'truncated array'],
    ['9b00000000ffffffff', 'array count larger than the input'],
    ['ba00ffffff', 'map count larger than the input'],
    ['7a0000ffff', 'text length larger than the input'],
    ['', 'empty input'],
    ['ff', 'stray break'],
    ['1c', 'reserved additional info'],
  ]
  for (const [h, why] of REJECT) {
    it(`rejects ${why}`, () => {
      expect(() => decodeCbor(hex(h))).toThrow(expect.objectContaining({ name: 'CborDecodeError' }))
    })
  }

  it('rejects nesting deeper than MAX_DEPTH without blowing the stack', () => {
    expect(() => decodeCbor(new Uint8Array(100_000).fill(0x81))).toThrow(/nested too deep/)
    const ok = new Uint8Array(MAX_DEPTH + 1).fill(0x81)
    ok[MAX_DEPTH] = 0x00
    expect(() => decodeCbor(ok)).not.toThrow()
  })
})

describe('base64url', () => {
  // RFC 4648 §10 test vectors, unpadded.
  const RFC: [string, string][] = [
    ['', ''],
    ['f', 'Zg'],
    ['fo', 'Zm8'],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg'],
    ['fooba', 'Zm9vYmE'],
    ['foobar', 'Zm9vYmFy'],
  ]
  for (const [plain, enc] of RFC) {
    it(`"${plain}" <-> "${enc}"`, () => {
      const b = new TextEncoder().encode(plain)
      expect(toBase64Url(b)).toBe(enc)
      expect(fromBase64Url(enc)).toEqual(b)
    })
  }

  it('uses - and _ and never pads', () => {
    expect(toBase64Url(new Uint8Array([0xfb, 0xff, 0xbf]))).toBe('-_-_')
    expect(toBase64Url(new Uint8Array([0xff]))).toBe('_w')
  })

  it('rejects padding, foreign characters, impossible lengths and non-canonical tails', () => {
    for (const bad of ['Zg==', 'Zm9v+', 'Zm9v/', 'Z', 'Zm9vY', 'Zh', 'Zm9', 'Zm-', 'é']) {
      expect(fromBase64Url(bad), bad).toBeNull()
    }
  })
})

describe('CRC-32', () => {
  it('matches the IEEE check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    expect(crc32(new Uint8Array())).toBe(0)
  })

  it('is 4 big-endian bytes in base64url, 6 characters', () => {
    // 0xCBF43926 -> y_Q5Jg
    expect(crcText('123456789')).toBe('y_Q5Jg')
    expect(crcText('SC42.1.')).toHaveLength(6)
  })
})
