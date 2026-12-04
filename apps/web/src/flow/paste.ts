// F4: paste or drop → decode in the browser → one status per outcome.
// Every codec error kind maps to its own state and a "how to fix it" line (flow.err*).

import { decode, type DecodeError, MetaKey, type Payload, PayloadKey } from '@unwrapped/codec'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { payloadHasSecret } from './secrets'

export type PasteErrorKind = DecodeError['kind'] | 'secret'

export type PasteStatus =
  | { kind: 'empty' }
  | { kind: 'checking' }
  | { kind: 'error'; error: PasteErrorKind }
  | { kind: 'ok'; payload: Payload; framed: string; nonceMismatch: boolean }

/** The copy key shown for each failure. Exhaustive over the codec's error union. */
export const ERROR_COPY: Record<PasteErrorKind, keyof typeof flowCopy> = {
  not_found: 'errNotFound',
  too_long: 'errTooLong',
  crc_mismatch: 'errChecksum',
  unknown_version: 'errVersion',
  // Inflates past 64 KB: no real Unwrapped string is that big.
  decompress_limit: 'errTooLong',
  cbor_invalid: 'errDecode',
  schema_invalid: 'errSchema',
  secret: 'errSecret',
}

export function errorText(kind: PasteErrorKind): string {
  return flowCopy[ERROR_COPY[kind]].text
}

/**
 * Decode pasted text. Never throws. `expectedNonce` is the prompt's nonce from this page
 * lifetime; a mismatch only warns (the user may have reloaded or used an older prompt).
 */
export async function checkPaste(
  text: string,
  expectedNonce: number | null,
): Promise<Exclude<PasteStatus, { kind: 'checking' }>> {
  if (text.trim() === '') return { kind: 'empty' }
  let result: Awaited<ReturnType<typeof decode>>
  try {
    result = await decode(text)
  } catch {
    return { kind: 'error', error: 'cbor_invalid' }
  }
  if (!result.ok) return { kind: 'error', error: result.error.kind }
  if (payloadHasSecret(result.payload)) return { kind: 'error', error: 'secret' }
  const nonce = result.payload[PayloadKey.meta][MetaKey.nonce]
  return {
    kind: 'ok',
    payload: result.payload,
    framed: result.framed,
    nonceMismatch: expectedNonce !== null && nonce !== expectedNonce,
  }
}

/** Largest file we read from a drop: the string is ≤ 8,000 chars; leave room for a newline. */
export const MAX_DROP_BYTES = 64 * 1024

/** Text of a dropped sc42.txt (or any small text file). Null when it is not a usable file. */
export async function readDroppedFile(file: File | undefined | null): Promise<string | null> {
  if (!file || file.size > MAX_DROP_BYTES) return null
  try {
    return await file.text()
  } catch {
    return null
  }
}
