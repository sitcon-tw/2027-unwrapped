// Browser entry: deflate-raw through Compression Streams. Async only. Also runs on Node >= 18,
// which has the same globals.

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

function concat(chunks: Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

/**
 * deflate-raw through CompressionStream. Browsers do not expose a level (Chromium uses zlib's
 * default), so the bytes can differ from the Node encoder's level 9; both decode the same.
 */
export async function deflateRawWeb(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * Inflate deflate-raw as a stream and stop as soon as the output passes `limit` bytes, so a
 * compression bomb never gets materialised.
 */
export async function inflateRawWeb(
  bytes: Uint8Array,
  limit: number = LIMITS.maxInflatedBytes,
): Promise<InflateResult> {
  const ds = new DecompressionStream('deflate-raw')
  const writer = ds.writable.getWriter()
  // Errors surface on the readable side; swallow them here so nothing is left unhandled.
  writer
    .write(bytes as Uint8Array<ArrayBuffer>)
    .then(() => writer.close())
    .catch(() => undefined)
  const reader = ds.readable.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > limit) {
        await reader.cancel().catch(() => undefined)
        return { ok: false, reason: 'limit' }
      }
      chunks.push(value)
    }
  } catch {
    return { ok: false, reason: 'corrupt' }
  }
  return { ok: true, bytes: concat(chunks, total) }
}

/**
 * Encode a payload into an SC42 string. Validates first.
 * Rejects with PayloadInvalidError, FramedTooLongError or CborEncodeError.
 */
export async function encode(payload: Payload): Promise<string> {
  return frameCompressed(await deflateRawWeb(payloadToCbor(payload)))
}

/** Decode a paste (any text containing an SC42 string). Never rejects on bad input. */
export async function decode(text: string): Promise<DecodeResult> {
  const p = prepare(text)
  if (!p.ok) return p
  return finish(p.decoder, p.framed, await inflateRawWeb(p.compressed))
}
