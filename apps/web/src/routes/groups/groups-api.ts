// Group calls for /groups (B6b endpoints through B8's client). Creating and joining prove the
// GitHub identity with the identity ticket from this page's GitHub login, as
// `Authorization: Ticket <ticket>` (identityAuthorization: throws 'no-ticket' without one). No
// GitHub token is ever sent. GET answers 404 until a group has 10 members, also for unknown codes.

import type { components } from '@/api/schema.gen'
import { getApi, whenBackendReady } from '@/api/backend'
import { call } from '@/api/client'
import { ApiError } from '@/api/problem'
import { identityAuthorization } from '@/auth/github'
import { recordUpload } from '@/data/uploads'

import type { JoinFields } from './intent'

export type GroupAggregate = components['schemas']['GroupAggregate']

export interface Joined {
  code: string
  members: number
}

async function api() {
  await whenBackendReady()
  const client = getApi()
  if (!client) throw new Error('No backend')
  return client
}

const body = (f: JoinFields) => ({
  persona: f.persona,
  commits: f.commits,
  top_question_type: f.question,
})

type Client = NonNullable<ReturnType<typeof getApi>>

async function joinWith(
  client: Client,
  authorization: string,
  code: string,
  fields: JoinFields,
): Promise<Joined> {
  const res = await call(
    client.POST('/v1/groups/{code}/members', {
      params: { path: { code } },
      body: body(fields),
      headers: { authorization },
    }),
  )
  if (res.delete_token) {
    try {
      // Listed on /me for this page lifetime, with a delete link the user can keep.
      recordUpload({ id: res.code, kind: 'group', deleteToken: res.delete_token })
    } catch {
      // An id or token outside the expected shape is simply not listed.
    }
  }
  return { code: res.code, members: res.members }
}

/** Join a group with the identity ticket. */
export async function joinGroup(code: string, fields: JoinFields): Promise<Joined> {
  const client = await api()
  return joinWith(client, identityAuthorization(), code, fields)
}

/** Create a group and, when there are fields to join with, join the creator with the same ticket. */
export async function createGroup(
  name: string,
  fields: JoinFields | null,
): Promise<{ code: string; name: string; joined: Joined | null }> {
  const client = await api()
  const authorization = identityAuthorization()
  const created = await call(
    client.POST('/v1/groups', { body: { name }, headers: { authorization } }),
  )
  const joined = fields ? await joinWith(client, authorization, created.code, fields) : null
  return { code: created.code, name: created.name, joined }
}

/** The group card's numbers, or null while it has fewer than 10 members (or does not exist). */
export async function getGroup(code: string): Promise<GroupAggregate | null> {
  const client = await api()
  try {
    return await call(client.GET('/v1/groups/{code}', { params: { path: { code } } }))
  } catch (error) {
    if (error instanceof ApiError && error.problem.status === 404) return null
    throw error
  }
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.problem.status === 404
}
