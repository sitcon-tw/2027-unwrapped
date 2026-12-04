// SC42 framing and the platform-independent half of the pipeline. The Node and browser entry
// points (node.ts, browser.ts) only add deflate-raw on top of this file.
//
//   SC42.<version>.<base64url(deflate-raw(CBOR(payload)))>.<base64url(CRC-32 of the text before)>

import { CborDecodeError, decodeCbor, encodeCbor } from './cbor'
import { LIMITS, SCHEMA_VERSION, type Payload } from './schema'
import { crcText, fromBase64Url, toBase64Url } from './text'
import { validatePayloadV1, type Issue } from './validate'

/** Prefix every SC42 string starts with. */
export const SC42_PREFIX = 'SC42'

/** Pasted text longer than this is refused before any scanning (the string itself is <= 8,000). */
export const MAX_PASTE_CHARS = 1_000_000

/** Why a paste could not be decoded. `kind` is stable; the other fields are for diagnostics. */
export type DecodeError =
  /** No `SC42.` string in the paste. */
  | { kind: 'not_found' }
  /** The string (or the whole paste) is longer than LIMITS.maxFramedChars. */
  | { kind: 'too_long'; length: number }
  /** The checksum does not match: a character was lost or changed while copying. */
  | { kind: 'crc_mismatch' }
  /** The schema version has no decoder on this site. */
  | { kind: 'unknown_version'; version: string }
  /** The data inflates past LIMITS.maxInflatedBytes (compression bomb guard). */
  | { kind: 'decompress_limit' }
  /**
   * The bytes are not valid: bad base64url, a broken deflate stream, or non-canonical CBOR. With a
   * matching CRC this means the string was produced wrongly, not mangled in transit.
   */
  | { kind: 'cbor_invalid'; detail: string }
  /** The CBOR decodes but breaks the schema. `path` is the first offending JSON pointer. */
  | { kind: 'schema_invalid'; path: string; issues: Issue[] }

export type DecodeResult =
  | { ok: true; payload: Payload; version: number; framed: string }
  | { ok: false; error: DecodeError }

/** Thrown by the encoders when the payload breaks the schema. */
export class PayloadInvalidError extends Error {
  override name = 'PayloadInvalidError'
  constructor(readonly issues: Issue[]) {
    super(
      `payload breaks the SC42 schema: ${issues.map((i) => `${i.path} ${i.message}`).join('; ')}`,
    )
  }
}

/** Thrown by the encoders when the framed string would exceed LIMITS.maxFramedChars. */
export class FramedTooLongError extends Error {
  override name = 'FramedTooLongError'
  constructor(readonly length: number) {
    super(`framed string is ${length} characters, limit ${LIMITS.maxFramedChars}`)
  }
}

// ----------------------------------------------------------------- version registry

export type Compression = 'deflate-raw'

/** Everything that may differ between schema versions. */
export interface VersionDecoder {
  readonly version: number
  readonly compression: Compression
  /** Inflated bytes in, validated payload out. */
  decodePayload(
    bytes: Uint8Array,
  ): { ok: true; payload: Payload } | { ok: false; error: DecodeError }
}

function cborThenSchema(validate: (v: unknown) => Issue[]): VersionDecoder['decodePayload'] {
  return (bytes) => {
    let value: unknown
    try {
      value = decodeCbor(bytes)
    } catch (e) {
      if (e instanceof CborDecodeError)
        return { ok: false, error: { kind: 'cbor_invalid', detail: e.message } }
      throw e
    }
    const issues = validate(value)
    if (issues.length > 0)
      return { ok: false, error: { kind: 'schema_invalid', path: issues[0]!.path, issues } }
    return { ok: true, payload: value as Payload }
  }
}

/**
 * One decoder per schema version that ever shipped. Never remove an entry: old strings must keep
 * decoding. A new version adds `decoders[2] = …` with its own validator (and output type).
 */
export const decoders: Readonly<Partial<Record<number, VersionDecoder>>> = Object.freeze({
  1: { version: 1, compression: 'deflate-raw', decodePayload: cborThenSchema(validatePayloadV1) },
})

// ----------------------------------------------------------------- paste cleanup and search

const BLOCKQUOTE = /^[ \t]*(?:>[ \t]?)+/gm
const MD_ESCAPE = /\\([_-])/g
// Whitespace (incl. NBSP and other Unicode spaces), zero-width chars, BOM, soft hyphen.
const INVISIBLE = /[\s\u200B-\u200D\u2060\uFEFF\u00AD\u180E]/g
const FRAMED = /SC42\.(\d{1,9})\.([A-Za-z0-9_-]+)(?:\.([A-Za-z0-9_-]*))?/g
const CRC_CHARS = 6

/**
 * Step 1: normalise a paste. Drops Markdown blockquote markers at line starts and backslash
 * escapes before `_` and `-`, then all whitespace, line breaks and zero-width characters.
 */
export function cleanPaste(text: string): string {
  return text.replace(BLOCKQUOTE, '').replace(MD_ESCAPE, '$1').replace(INVISIBLE, '')
}

export interface FoundString {
  framed: string
  version: string
  data: string
}

/**
 * Steps 2-3: find `SC42.` strings in the cleaned paste and return the first whose CRC matches.
 * The checksum is always 6 characters, so text glued to its end (a line break removed in step 1)
 * is cut off. A truncated string with no checksum counts as a CRC mismatch.
 */
export function findFramed(cleaned: string): FoundString | DecodeError {
  let sawLong = 0
  let sawCandidate = false
  for (const m of cleaned.matchAll(FRAMED)) {
    sawCandidate = true
    const [, version = '', data = '', tail = ''] = m
    const crc = tail.slice(0, CRC_CHARS)
    const body = `${SC42_PREFIX}.${version}.${data}`
    const framed = `${body}.${crc}`
    if (framed.length > LIMITS.maxFramedChars) {
      sawLong = Math.max(sawLong, framed.length)
      continue
    }
    if (crc.length === CRC_CHARS && crcText(body) === crc) return { framed, version, data }
  }
  if (!sawCandidate) return { kind: 'not_found' }
  if (sawLong > 0) return { kind: 'too_long', length: sawLong }
  return { kind: 'crc_mismatch' }
}

/** Wrap base64url data in the frame: prefix, version, data, CRC-32. */
export function frame(version: number, data: string): string {
  const body = `${SC42_PREFIX}.${version}.${data}`
  return `${body}.${crcText(body)}`
}

// ----------------------------------------------------------------- shared pipeline

export type InflateResult =
  { ok: true; bytes: Uint8Array } | { ok: false; reason: 'limit' | 'corrupt' }

/** Steps 1-4 plus base64url: everything before inflating. */
export function prepare(
  text: string,
):
  | { ok: true; framed: string; decoder: VersionDecoder; compressed: Uint8Array }
  | { ok: false; error: DecodeError } {
  if (text.length > MAX_PASTE_CHARS)
    return { ok: false, error: { kind: 'too_long', length: text.length } }
  const found = findFramed(cleanPaste(text))
  if ('kind' in found) return { ok: false, error: found }
  const n = Number(found.version)
  const decoder = String(n) === found.version ? decoders[n] : undefined
  if (!decoder) return { ok: false, error: { kind: 'unknown_version', version: found.version } }
  const compressed = fromBase64Url(found.data)
  if (!compressed)
    return { ok: false, error: { kind: 'cbor_invalid', detail: 'data is not canonical base64url' } }
  return { ok: true, framed: found.framed, decoder, compressed }
}

/** Steps 6-7 after the platform inflated the data. */
export function finish(
  decoder: VersionDecoder,
  framed: string,
  inflated: InflateResult,
): DecodeResult {
  if (!inflated.ok) {
    return inflated.reason === 'limit'
      ? { ok: false, error: { kind: 'decompress_limit' } }
      : { ok: false, error: { kind: 'cbor_invalid', detail: 'broken deflate-raw stream' } }
  }
  const r = decoder.decodePayload(inflated.bytes)
  return r.ok ? { ok: true, payload: r.payload, version: decoder.version, framed } : r
}

/** Validate and serialise a payload for the current version (encoder side, before deflate). */
export function payloadToCbor(payload: Payload): Uint8Array {
  const issues = validatePayloadV1(payload)
  if (issues.length > 0) throw new PayloadInvalidError(issues)
  return encodeCbor(payload)
}

/** Frame compressed bytes for the current version and enforce the length limit. */
export function frameCompressed(compressed: Uint8Array): string {
  const framed = frame(SCHEMA_VERSION, toBase64Url(compressed))
  if (framed.length > LIMITS.maxFramedChars) throw new FramedTooLongError(framed.length)
  return framed
}
