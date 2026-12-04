// Upload records for "my uploads". Memory only (PLAN-impl §2.5, T1 F-WEB-2): any script on
// sitcon.org can read Web Storage, so the records and their delete tokens are lost on
// reload. The user keeps the delete link (token in its hash, never sent to a server), or
// deletes through a GitHub re-login.

import type { UploadKind, UploadRecord } from '@unwrapped/model'

import { store, updateSlice } from './store'

const UPLOAD_ID = /^[A-Za-z0-9_-]{10,22}$/
const DELETE_TOKEN = /^[A-Za-z0-9_-]{43}$/

/** `{origin}{BASE_URL}`: where this frontend is served. */
export function frontendBase(): string {
  return new URL(import.meta.env.BASE_URL, globalThis.location.origin).href
}

/** `{frontend}/me#del=<id>.<token>` for the user to keep. Throws on malformed id or token. */
export function makeDeleteLink(
  id: string,
  token: string,
  frontend: string = frontendBase(),
): string {
  if (!UPLOAD_ID.test(id) || !DELETE_TOKEN.test(token))
    throw new Error('Invalid upload id or token')
  const base = frontend.endsWith('/') ? frontend : `${frontend}/`
  return `${base}me#del=${id}.${token}`
}

/** Read `#del=<id>.<token>` (from a delete link's hash). Null when absent or malformed. */
export function parseDeleteHash(hash: string): { id: string; token: string } | null {
  const m = /^#?del=([A-Za-z0-9_-]{10,22})\.([A-Za-z0-9_-]{43})$/.exec(hash)
  return m ? { id: m[1]!, token: m[2]! } : null
}

/** Remember a fresh upload (after POST returned its id and one-time delete token). */
export function recordUpload(
  upload: { id: string; kind: UploadKind; deleteToken: string },
  now: Date = new Date(),
): UploadRecord {
  const record: UploadRecord = {
    id: upload.id,
    kind: upload.kind,
    deleteLink: makeDeleteLink(upload.id, upload.deleteToken),
    createdAt: now.toISOString(),
  }
  const others = store.getState().uploads.items.filter((r) => r.id !== record.id)
  updateSlice('uploads', { items: [...others, record] })
  return record
}

/** Forget a record (after deleting it on the server). */
export function forgetUpload(id: string): void {
  updateSlice('uploads', { items: store.getState().uploads.items.filter((r) => r.id !== id) })
}

/** The delete token of a record, read back from its link. */
export function deleteTokenOf(record: UploadRecord): string | null {
  const hash = new URL(record.deleteLink).hash
  return parseDeleteHash(hash)?.token ?? null
}
