// Delete an upload with its delete token (`Authorization: Bearer`), for /me. The token comes
// from the in-memory record or from a `#del=` link the user kept; it is never stored.

import type { UploadKind } from '@unwrapped/model'

import { getApi } from '@/api/backend'
import { call } from '@/api/client'
import { ApiError } from '@/api/problem'
import { store } from '@/data/store'
import { deleteTokenOf, forgetUpload } from '@/data/uploads'

export type DeleteResult = 'deleted' | 'failed' | 'off'

/** One DELETE for a known kind. Resolves with the HTTP status (204 on success). */
async function deleteOne(kind: UploadKind, id: string, token: string): Promise<number> {
  const api = getApi()
  if (!api) return 0
  const headers = { authorization: `Bearer ${token}` }
  const path = { params: { path: { id } }, headers }
  try {
    switch (kind) {
      case 'card':
        await call(api.DELETE('/v1/cards/{id}', path))
        break
      case 'question':
        await call(api.DELETE('/v1/questions/{id}', path))
        break
      case 'twin':
        await call(api.DELETE('/v1/twins/{id}', path))
        break
      case 'group':
        await call(
          api.DELETE('/v1/groups/{code}/members/me', { params: { path: { code: id } }, headers }),
        )
        break
    }
    return 204
  } catch (error) {
    return error instanceof ApiError ? error.problem.status : 0
  }
}

/** Kinds a bare `#del=<id>.<token>` link may be, tried in this order (cards first). */
const LINK_KINDS: readonly UploadKind[] = ['card', 'question', 'twin']
/** Group codes (`^[a-z]+-[a-z]+-[0-9]{2}$`) never look like a random upload id. */
const GROUP_CODE = /^[a-z]+-[a-z]+-[0-9]{2}$/

function afterDelete(kind: UploadKind, id: string): void {
  forgetUpload(id)
  const twin = store.getState().twin.state
  if (kind === 'twin' && 'id' in twin && twin.id === id) {
    store.setState({ twin: { state: { status: 'not-joined' } } })
  }
}

/**
 * Delete `id` with `token`. With a known kind, one request; from a bare delete link (kind
 * unknown, e.g. after a reload), a group code leaves that group, and any other id tries the
 * kinds in turn while the server says 404. Leaving a group uses the member delete token, so no
 * GitHub round trip is needed.
 */
export async function deleteUpload(
  id: string,
  token: string,
  kind?: UploadKind,
): Promise<DeleteResult> {
  if (!getApi()) return 'off'
  const kinds = kind ? [kind] : GROUP_CODE.test(id) ? (['group'] as const) : LINK_KINDS
  for (const k of kinds) {
    const status = await deleteOne(k, id, token)
    if (status === 204) {
      afterDelete(k, id)
      return 'deleted'
    }
    if (status !== 404) return 'failed'
  }
  return 'failed'
}

/** The kind of `id` if this page lifetime uploaded it. */
export function knownKind(id: string): UploadKind | undefined {
  return store.getState().uploads.items.find((r) => r.id === id)?.kind
}

/** Delete a record of this page lifetime with the token kept in its link. */
export function deleteRecord(id: string): Promise<DeleteResult> {
  const record = store.getState().uploads.items.find((r) => r.id === id)
  const token = record ? deleteTokenOf(record) : null
  if (!record || !token) return Promise.resolve('failed')
  return deleteUpload(record.id, token, record.kind)
}
