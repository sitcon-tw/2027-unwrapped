// Upload records for "my uploads". sessionStorage only: localStorage is readable by every
// page on sitcon.org. The delete token lives only inside the delete link, in its hash, which
// browsers never send to a server.

import type { UploadKind, UploadRecord } from '@unwrapped/model'

import { readJson, STORAGE_KEYS, writeJson } from './storage'
import { store, updateSlice } from './store'

const UPLOAD_ID = /^[A-Za-z0-9_-]{10,22}$/
const DELETE_TOKEN = /^[A-Za-z0-9_-]{43}$/
const KINDS: readonly UploadKind[] = ['card', 'twin', 'group', 'question']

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

function isRecord(v: unknown): v is UploadRecord {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return (
    typeof r.id === 'string' &&
    UPLOAD_ID.test(r.id) &&
    typeof r.kind === 'string' &&
    (KINDS as readonly string[]).includes(r.kind) &&
    typeof r.deleteLink === 'string' &&
    typeof r.createdAt === 'string'
  )
}

/** Records saved earlier in this tab. */
export function loadUploads(): UploadRecord[] {
  const raw = readJson('session', STORAGE_KEYS.uploads)
  return Array.isArray(raw) ? raw.filter(isRecord) : []
}

function save(items: UploadRecord[]): void {
  writeJson('session', STORAGE_KEYS.uploads, items.length ? items : null)
  updateSlice('uploads', { items })
}

/** Put this tab's saved records into the store. Call once at startup. */
export function hydrateUploads(): void {
  updateSlice('uploads', { items: loadUploads() })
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
  save([...others, record])
  return record
}

/** Forget a record (after deleting it on the server). */
export function forgetUpload(id: string): void {
  save(store.getState().uploads.items.filter((r) => r.id !== id))
}

/** The delete token of a record, read back from its link. */
export function deleteTokenOf(record: UploadRecord): string | null {
  const hash = new URL(record.deleteLink).hash
  return parseDeleteHash(hash)?.token ?? null
}
