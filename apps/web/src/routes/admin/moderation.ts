// Moderation calls for /admin/questions. The admin token is passed in by the page, which keeps
// it in React state only: never in Web Storage, the URL or the store (C7 spec, PLAN-impl §2.5).

import { ApiError } from '@/api/problem'
import { getApi, whenBackendReady } from '@/api/backend'
import { call } from '@/api/client'

export interface PendingQuestion {
  id: string
  /** Untrusted user text; React escapes it when rendered. */
  text: string
}

export interface PendingPage {
  total: number
  items: PendingQuestion[]
}

/** Why a call failed, as far as the page cares. */
export type ModerationFailure = 'token' | 'other'

export function failureOf(error: unknown): ModerationFailure {
  return error instanceof ApiError && (error.problem.status === 401 || error.problem.status === 403)
    ? 'token'
    : 'other'
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` })

async function api() {
  await whenBackendReady()
  const client = getApi()
  if (!client) throw new Error('No backend')
  return client
}

/** The oldest pending questions (up to 50) and how many are pending in all. */
export async function listPending(token: string): Promise<PendingPage> {
  const client = await api()
  const page = await call(
    client.GET('/v1/admin/questions', {
      params: { query: { status: 'pending', limit: 50 } },
      headers: bearer(token),
    }),
  )
  return { total: page.total, items: page.items.map(({ id, text }) => ({ id, text })) }
}

export async function moderate(
  token: string,
  id: string,
  decision: 'approve' | 'reject',
): Promise<void> {
  const client = await api()
  const options = { params: { path: { id } }, headers: bearer(token) }
  await call(
    decision === 'approve'
      ? client.POST('/v1/admin/questions/{id}/approve', options)
      : client.POST('/v1/admin/questions/{id}/reject', options),
  )
}
