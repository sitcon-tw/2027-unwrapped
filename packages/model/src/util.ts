// Small pure helpers shared by the view-model builders: time, ratios, hashing, seeded random.

import type { DateRange, IsoDate, LocalMoment, Permille } from './types'

type Stamp = readonly [at: number, offset: number]

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))

export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)

/** Ratio as permille, clamped to 0..1000; 0 when the denominator is not positive. */
export const permille = (num: number, den: number): Permille =>
  den > 0 && Number.isFinite(num) ? clamp(Math.round((1000 * num) / den), 0, 1000) : 0

/** Days since 1970-01-01 (local calendar day) to `YYYY-MM-DD`. */
export function dayToIso(day: number): IsoDate {
  return new Date(day * 86_400_000).toISOString().slice(0, 10)
}

export function dayRange(first: number, last: number): DateRange {
  return { from: dayToIso(first), to: dayToIso(last) }
}

/** Resolve a payload stamp to the wall clock it was recorded in. */
export function toLocal(stamp: Stamp | null | undefined): LocalMoment | null {
  if (!stamp) return null
  const [at, offset] = stamp
  const d = new Date((at + offset * 60) * 1000)
  return {
    at,
    offset,
    date: d.toISOString().slice(0, 10),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  }
}

/** Sum a 24x7 histogram (index = weekday * 24 + hour) into 24 hourly counts. */
export function byHour(hourWeek: readonly number[]): number[] {
  const out = Array.from({ length: 24 }, () => 0)
  for (let i = 0; i < hourWeek.length; i++) out[i % 24]! += hourWeek[i] ?? 0
  return out
}

/** Sum of hourWeek cells for the given weekdays (0 = Monday) and hours. */
export function cells(
  hourWeek: readonly number[],
  days: readonly number[],
  hours: readonly number[],
): number {
  let n = 0
  for (const d of days) for (const h of hours) n += hourWeek[d * 24 + h] ?? 0
  return n
}

export const range = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

// ---------------------------------------------------------------- hashing

/** FNV-1a 32-bit over the UTF-8 bytes of `s`. Used for the universe seed. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5
  for (const b of new TextEncoder().encode(s)) {
    h ^= b
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32: small seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fisher-Yates shuffle driven by a seed. Returns a new array; the input is untouched. */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items]
  const rand = mulberry32(seed)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

// ---------------------------------------------------------------- SHA-256 / HMAC (sync)
// The repo hash (docs/contracts/payload.md "Repo hash") must be computed inside the pure,
// synchronous buildViewModel, so WebCrypto (async) is not an option. Checked against
// fixtures/repo-hash.ts (WebCrypto) in util.test.ts.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

export function sha256(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8
  const padded = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64)
  padded.set(data)
  padded[data.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor(bitLen / 2 ** 32))
  view.setUint32(padded.length - 4, bitLen >>> 0)
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  const w = new Uint32Array(64)
  const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n))
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!
      const b = w[i - 2]!
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10)
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0
    }
    let a = h[0]!
    let b = h[1]!
    let c = h[2]!
    let d = h[3]!
    let e = h[4]!
    let f = h[5]!
    let g = h[6]!
    let hh = h[7]!
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const t1 = (hh + S1 + ch + K[i]! + w[i]!) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      hh = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    h[0] = (h[0]! + a) >>> 0
    h[1] = (h[1]! + b) >>> 0
    h[2] = (h[2]! + c) >>> 0
    h[3] = (h[3]! + d) >>> 0
    h[4] = (h[4]! + e) >>> 0
    h[5] = (h[5]! + f) >>> 0
    h[6] = (h[6]! + g) >>> 0
    h[7] = (h[7]! + hh) >>> 0
  }
  const out = new Uint8Array(32)
  const ov = new DataView(out.buffer)
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i]!)
  return out
}

export function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const block = new Uint8Array(64)
  block.set(key.length > 64 ? sha256(key) : key)
  const inner = new Uint8Array(64 + msg.length)
  const outer = new Uint8Array(64 + 32)
  for (let i = 0; i < 64; i++) {
    inner[i] = block[i]! ^ 0x36
    outer[i] = block[i]! ^ 0x5c
  }
  inner.set(msg, 64)
  outer.set(sha256(inner), 64)
  return sha256(outer)
}

const enc = new TextEncoder()

/** Salted repo hash: first 6 bytes of HMAC-SHA256(SHA-256("sc42/repo-salt/v1/" + nonce), lower(identity)). */
export function repoHashSync(nonce: number, identity: string): number {
  const salt = sha256(enc.encode(`sc42/repo-salt/v1/${nonce}`))
  const mac = hmacSha256(salt, enc.encode(identity.toLowerCase()))
  let h = 0
  for (let i = 0; i < 6; i++) h = h * 256 + mac[i]!
  return h
}
