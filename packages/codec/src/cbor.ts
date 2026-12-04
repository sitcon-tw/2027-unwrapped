// Minimal CBOR (RFC 8949) for the SC42 payload: uint, nint, bytes, text, array, map, bool, null.
//
// Encoding is deterministic (RFC 8949 §4.2.1): every head uses the shortest form, lengths are
// definite, and map keys are sorted by the bytewise order of their encodings. Map keys are
// unsigned integers only, because that is all the schema uses.
//
// Decoding is strict: it accepts exactly what the encoder produces. Floats, tags, undefined,
// indefinite lengths, non-shortest heads, unsorted or duplicate map keys, invalid UTF-8,
// integers outside the JS safe range and trailing bytes are all rejected. Maps decode to plain
// objects keyed by decimal strings, which matches the JSON representation in payload.md.

/** A value the codec can carry. Maps are plain objects (decimal-string keys) or Map<number>. */
export type CborValue =
  | number
  | boolean
  | null
  | string
  | Uint8Array
  | readonly CborValue[]
  | ReadonlyMap<number, CborValue>
  | { readonly [key: string]: CborValue }

/** Thrown by encodeCbor for values outside the supported subset. */
export class CborEncodeError extends Error {
  override name = 'CborEncodeError'
}

/** Thrown by decodeCbor for any input that is not canonical CBOR in the supported subset. */
export class CborDecodeError extends Error {
  override name = 'CborDecodeError'
}

/** Maximum nesting of arrays and maps. The schema needs 5; the rest is headroom. */
export const MAX_DEPTH = 16

const TWO_32 = 2 ** 32
const KEY_PATTERN = /^(0|[1-9]\d*)$/
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/

// ----------------------------------------------------------------- encode

class Writer {
  private buf = new Uint8Array(256)
  private len = 0

  private reserve(n: number): void {
    if (this.len + n <= this.buf.length) return
    let size = this.buf.length * 2
    while (size < this.len + n) size *= 2
    const next = new Uint8Array(size)
    next.set(this.buf.subarray(0, this.len))
    this.buf = next
  }

  byte(b: number): void {
    this.reserve(1)
    this.buf[this.len++] = b
  }

  bytes(b: Uint8Array): void {
    this.reserve(b.length)
    this.buf.set(b, this.len)
    this.len += b.length
  }

  /** Major type plus argument, shortest form. `n` is a non-negative safe integer. */
  head(major: number, n: number): void {
    const m = major << 5
    if (n < 24) this.byte(m | n)
    else if (n < 0x100) {
      this.byte(m | 24)
      this.byte(n)
    } else if (n < 0x10000) {
      this.byte(m | 25)
      this.byte(n >>> 8)
      this.byte(n & 0xff)
    } else if (n < TWO_32) {
      this.byte(m | 26)
      this.u32(n)
    } else {
      this.byte(m | 27)
      this.u32(Math.floor(n / TWO_32))
      this.u32(n % TWO_32)
    }
  }

  private u32(n: number): void {
    this.byte((n >>> 24) & 0xff)
    this.byte((n >>> 16) & 0xff)
    this.byte((n >>> 8) & 0xff)
    this.byte(n & 0xff)
  }

  result(): Uint8Array {
    return this.buf.slice(0, this.len)
  }
}

const utf8 = new TextEncoder()

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) {
    const d = (a[i] as number) - (b[i] as number)
    if (d !== 0) return d
  }
  return a.length - b.length
}

function mapEntries(v: object, path: string): [number, CborValue][] {
  if (v instanceof Map) {
    return [...(v as ReadonlyMap<unknown, CborValue>)].map(([k, x]) => {
      if (typeof k !== 'number' || !Number.isSafeInteger(k) || k < 0)
        throw new CborEncodeError(`${path}: map key ${String(k)} is not an unsigned integer`)
      return [k, x]
    })
  }
  const proto = Object.getPrototypeOf(v) as unknown
  if (proto !== Object.prototype && proto !== null)
    throw new CborEncodeError(`${path}: unsupported object type`)
  return Object.entries(v as Record<string, CborValue>).map(([k, x]) => {
    if (!KEY_PATTERN.test(k) || !Number.isSafeInteger(Number(k)))
      throw new CborEncodeError(`${path}: map key "${k}" is not an unsigned integer`)
    return [Number(k), x]
  })
}

function write(w: Writer, v: unknown, path: string, depth: number): void {
  if (v === null) return w.byte(0xf6)
  if (v === false) return w.byte(0xf4)
  if (v === true) return w.byte(0xf5)
  if (typeof v === 'number') {
    if (!Number.isSafeInteger(v)) throw new CborEncodeError(`${path}: ${v} is not a safe integer`)
    if (Object.is(v, -0)) throw new CborEncodeError(`${path}: -0 is not an integer value`)
    return v >= 0 ? w.head(0, v) : w.head(1, -1 - v)
  }
  if (typeof v === 'string') {
    if (LONE_SURROGATE.test(v)) throw new CborEncodeError(`${path}: text has lone surrogates`)
    const b = utf8.encode(v)
    w.head(3, b.length)
    return w.bytes(b)
  }
  if (v instanceof Uint8Array) {
    w.head(2, v.length)
    return w.bytes(v)
  }
  if (depth >= MAX_DEPTH) throw new CborEncodeError(`${path}: nested deeper than ${MAX_DEPTH}`)
  if (Array.isArray(v)) {
    w.head(4, v.length)
    v.forEach((x, i) => write(w, x, `${path}/${i}`, depth + 1))
    return
  }
  if (typeof v === 'object') {
    // Keys are unsigned integers, so bytewise order of their encodings is numeric order.
    const entries = mapEntries(v, path).sort((a, b) => a[0] - b[0])
    w.head(5, entries.length)
    for (const [k, x] of entries) {
      w.head(0, k)
      write(w, x, `${path}/${k}`, depth + 1)
    }
    return
  }
  throw new CborEncodeError(`${path}: unsupported ${typeof v}`)
}

/** Encode a value with RFC 8949 deterministic encoding. Throws CborEncodeError. */
export function encodeCbor(value: unknown): Uint8Array {
  const w = new Writer()
  write(w, value, '', 0)
  return w.result()
}

// ----------------------------------------------------------------- decode

const strictUtf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

class Reader {
  pos = 0
  constructor(readonly buf: Uint8Array) {}

  fail(msg: string): never {
    throw new CborDecodeError(`${msg} at byte ${this.pos}`)
  }

  byte(): number {
    if (this.pos >= this.buf.length) this.fail('unexpected end of input')
    return this.buf[this.pos++] as number
  }

  take(n: number): Uint8Array {
    if (n > this.buf.length - this.pos) this.fail('length runs past the end of input')
    const out = this.buf.subarray(this.pos, this.pos + n)
    this.pos += n
    return out
  }

  /** Reads the argument of a head with additional info `ai`, enforcing the shortest form. */
  argument(ai: number): number {
    if (ai < 24) return ai
    let n: number
    let min: number
    if (ai === 24) {
      n = this.byte()
      min = 24
    } else if (ai === 25) {
      n = this.byte() * 0x100 + this.byte()
      min = 0x100
    } else if (ai === 26) {
      n = this.u32()
      min = 0x10000
    } else if (ai === 27) {
      const hi = this.u32()
      const lo = this.u32()
      if (hi >= 0x200000) this.fail('integer beyond the safe range')
      n = hi * TWO_32 + lo
      min = TWO_32
    } else return this.fail(ai === 31 ? 'indefinite length' : `reserved additional info ${ai}`)
    if (n < min) this.fail('non-shortest encoding')
    return n
  }

  private u32(): number {
    return ((this.byte() << 24) >>> 0) + (this.byte() << 16) + (this.byte() << 8) + this.byte()
  }
}

function read(r: Reader, depth: number): CborValue {
  const ib = r.byte()
  const major = ib >> 5
  const ai = ib & 0x1f
  switch (major) {
    case 0:
      return r.argument(ai)
    case 1: {
      const n = r.argument(ai)
      if (n >= Number.MAX_SAFE_INTEGER) r.fail('integer beyond the safe range')
      return -1 - n
    }
    case 2:
      return r.take(r.argument(ai)).slice()
    case 3: {
      const b = r.take(r.argument(ai))
      try {
        return strictUtf8.decode(b)
      } catch {
        return r.fail('invalid UTF-8')
      }
    }
    case 4: {
      const n = r.argument(ai)
      if (depth >= MAX_DEPTH) r.fail('nested too deep')
      // Every item takes at least one byte: refuse counts the input cannot hold.
      if (n > r.buf.length - r.pos) r.fail('array longer than the input')
      const out: CborValue[] = []
      for (let i = 0; i < n; i++) out.push(read(r, depth + 1))
      return out
    }
    case 5: {
      const n = r.argument(ai)
      if (depth >= MAX_DEPTH) r.fail('nested too deep')
      if (n * 2 > r.buf.length - r.pos) r.fail('map longer than the input')
      const out: Record<string, CborValue> = {}
      let prev: Uint8Array | null = null
      for (let i = 0; i < n; i++) {
        const start = r.pos
        const kb = r.byte()
        if (kb >> 5 !== 0) r.fail('map key is not an unsigned integer')
        const key = r.argument(kb & 0x1f)
        const raw = r.buf.subarray(start, r.pos)
        if (prev && compareBytes(prev, raw) >= 0) r.fail('map keys not in canonical order')
        prev = raw
        out[String(key)] = read(r, depth + 1)
      }
      return out
    }
    case 7:
      if (ai === 20) return false
      if (ai === 21) return true
      if (ai === 22) return null
      return r.fail(`unsupported simple or float value ${ai}`)
    default:
      return r.fail(`unsupported major type ${major}`)
  }
}

/** Decode exactly one canonical CBOR item filling the whole input. Throws CborDecodeError. */
export function decodeCbor(bytes: Uint8Array): CborValue {
  const r = new Reader(bytes)
  const v = read(r, 0)
  if (r.pos !== bytes.length) r.fail('trailing bytes')
  return v
}
