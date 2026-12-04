// Node entry: deflate-raw through node:zlib. Synchronous API for the collector, plus the same
// async API the browser entry has.

import { deflateRawSync, inflateRawSync } from 'node:zlib'

import {
  finish,
  frameCompressed,
  payloadToCbor,
  prepare,
  type DecodeResult,
  type InflateResult,
} from './core'
import { LIMITS, type Payload } from './schema'

export * from './index'

/** deflate-raw, level 9. */
export function deflateRawNode(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(deflateRawSync(bytes, { level: 9 }))
}

/** Inflate deflate-raw, refusing output larger than `limit` bytes. */
export function inflateRawNode(
  bytes: Uint8Array,
  limit: number = LIMITS.maxInflatedBytes,
): InflateResult {
  try {
    return { ok: true, bytes: new Uint8Array(inflateRawSync(bytes, { maxOutputLength: limit })) }
  } catch (e) {
    const code = (e as { code?: unknown }).code
    return { ok: false, reason: code === 'ERR_BUFFER_TOO_LARGE' ? 'limit' : 'corrupt' }
  }
}

/**
 * Encode a payload into an SC42 string. Validates first.
 * Throws PayloadInvalidError, FramedTooLongError or CborEncodeError.
 */
export function encodeSync(payload: Payload): string {
  return frameCompressed(deflateRawNode(payloadToCbor(payload)))
}

/** Decode a paste (any text containing an SC42 string). Never throws on bad input. */
export function decodeSync(text: string): DecodeResult {
  const p = prepare(text)
  if (!p.ok) return p
  return finish(p.decoder, p.framed, inflateRawNode(p.compressed))
}

/** Async twin of encodeSync, same signature as the browser entry. */
export function encode(payload: Payload): Promise<string> {
  return new Promise((resolve) => resolve(encodeSync(payload)))
}

/** Async twin of decodeSync, same signature as the browser entry. */
export function decode(text: string): Promise<DecodeResult> {
  return new Promise((resolve) => resolve(decodeSync(text)))
}
