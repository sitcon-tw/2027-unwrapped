// Streaming splitter for a top-level JSON array of objects: bytes in, one complete element at a
// time out, so a conversations.json far larger than a JavaScript string can hold is parsed one
// conversation at a time. Only `"`, `\`, `{`, `}`, `[` and `]` are tracked; all are ASCII and
// never occur inside a multi-byte UTF-8 sequence, so the bytes need no decoding here.

/** Why the bytes are not a JSON array of objects (or one element is past the size limit). */
export class JsonShapeError extends Error {
  override name = 'JsonShapeError'
  readonly reason: 'not-array' | 'not-object' | 'truncated' | 'trailing' | 'too-large'
  constructor(reason: JsonShapeError['reason']) {
    super(`json array: ${reason}`)
    this.reason = reason
  }
}

const QUOTE = 0x22
const BACKSLASH = 0x5c
const OPEN_BRACE = 0x7b
const CLOSE_BRACE = 0x7d
const OPEN_BRACKET = 0x5b
const CLOSE_BRACKET = 0x5d
const COMMA = 0x2c
const BOM = [0xef, 0xbb, 0xbf] as const

const isSpace = (b: number): boolean => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09

type State = 'start' | 'between' | 'element' | 'done'

export class JsonArraySplitter {
  private state: State = 'start'
  /** Bytes seen before the opening bracket. */
  private lead = 0
  private depth = 0
  private inString = false
  private escaped = false
  /** Pieces of the current element from earlier chunks. */
  private parts: Uint8Array[] = []
  private partBytes = 0
  private readonly maxElementBytes: number

  constructor(maxElementBytes: number) {
    this.maxElementBytes = maxElementBytes
  }

  /** Feed the next bytes; `onElement` gets every element completed by them, in order. */
  push(chunk: Uint8Array, onElement: (bytes: Uint8Array) => void): void {
    const n = chunk.length
    let i = 0
    let from = this.state === 'element' ? 0 : -1
    while (i < n) {
      if (this.state === 'element') {
        // The hot loop: everything inside one conversation.
        let depth = this.depth
        let inString = this.inString
        let escaped = this.escaped
        let closed = -1
        for (; i < n; i++) {
          const b = chunk[i]!
          if (inString) {
            if (escaped) escaped = false
            else if (b === BACKSLASH) escaped = true
            else if (b === QUOTE) inString = false
          } else if (b === QUOTE) inString = true
          else if (b === OPEN_BRACE || b === OPEN_BRACKET) depth++
          else if (b === CLOSE_BRACE || b === CLOSE_BRACKET) {
            if (--depth === 0) {
              closed = i
              i++
              break
            }
          }
        }
        this.depth = depth
        this.inString = inString
        this.escaped = escaped
        if (closed < 0) break
        onElement(this.take(chunk.subarray(from, closed + 1)))
        this.state = 'between'
        from = -1
        continue
      }
      const b = chunk[i]!
      if (this.state === 'start') {
        // A UTF-8 byte order mark may open the file.
        const bom = this.lead < BOM.length && b === BOM[this.lead]
        if (!bom && b === OPEN_BRACKET) this.state = 'between'
        else if (!bom && !isSpace(b)) throw new JsonShapeError('not-array')
        this.lead++
      } else if (this.state === 'between') {
        if (b === OPEN_BRACE) {
          this.state = 'element'
          this.depth = 1
          this.inString = false
          this.escaped = false
          from = i
        } else if (b === CLOSE_BRACKET) this.state = 'done'
        else if (!isSpace(b) && b !== COMMA) throw new JsonShapeError('not-object')
      } else if (!isSpace(b)) throw new JsonShapeError('trailing')
      i++
    }
    if (this.state === 'element' && from >= 0) {
      const rest = chunk.subarray(from)
      this.partBytes += rest.length
      if (this.partBytes > this.maxElementBytes) throw new JsonShapeError('too-large')
      this.parts.push(rest)
    }
  }

  /** The input ended: throws unless the array was closed. */
  end(): void {
    if (this.state !== 'done')
      throw new JsonShapeError(this.state === 'start' ? 'not-array' : 'truncated')
  }

  /** The current element: earlier pieces plus `last`. */
  private take(last: Uint8Array): Uint8Array {
    if (this.parts.length === 0) {
      if (last.length > this.maxElementBytes) throw new JsonShapeError('too-large')
      return last
    }
    const total = this.partBytes + last.length
    if (total > this.maxElementBytes) throw new JsonShapeError('too-large')
    const out = new Uint8Array(total)
    let o = 0
    for (const p of this.parts) {
      out.set(p, o)
      o += p.length
    }
    out.set(last, o)
    this.parts = []
    this.partBytes = 0
    return out
  }
}
