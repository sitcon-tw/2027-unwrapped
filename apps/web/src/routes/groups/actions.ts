// What a join or create on /groups does, apart from the page itself.
//
// Both need a GitHub identity. When this page still holds the identity ticket from the GitHub
// login (2 hours), the action runs right here with `Authorization: Ticket …`. Otherwise (no
// login, a username typed instead, a reload, or the ticket expired or was refused) the user goes
// through the identity login: a full-page OAuth round trip with no scope, after which the action
// comes back in the returnTo hash (intent.ts) and runs with the fresh ticket.

import { ApiError } from '@/api/problem'
import {
  AuthError,
  forgetIdentityTicket,
  hasIdentityTicket,
  reauthForIdentity,
} from '@/auth/github'

import { createGroup, getGroup, type GroupAggregate, isNotFound, joinGroup } from './groups-api'
import { type GroupIntent, intentHash } from './intent'

/** Members a group needs before its card exists (PLAN 社群卡). */
export const GROUP_MIN = 10

export type View =
  | { kind: 'form' }
  | { kind: 'working' }
  /** Joined; the card appears at 10. */
  | { kind: 'waiting'; code: string; members: number }
  /** Created without year data to join with: share the code, make your year, then join. */
  | { kind: 'created'; code: string }
  | { kind: 'card'; group: GroupAggregate }

export type Problem = 'not-found' | 'failed' | null

export interface Outcome {
  view: View
  problem: Problem
  /** Prefill for the form when the action could not finish. */
  code?: string
  name?: string
}

async function afterJoin(code: string, members: number): Promise<View> {
  if (members >= GROUP_MIN) {
    const group = await getGroup(code).catch(() => null)
    if (group) return { kind: 'card', group }
  }
  return { kind: 'waiting', code, members }
}

const noTicket = (error: unknown) => error instanceof AuthError && error.code === 'no-ticket'
const refused = (error: unknown) => error instanceof ApiError && error.problem.status === 401

/** `login`: there was no identity to act with (no ticket here, or the backend refused it). */
type Attempt = { kind: 'done' | 'login'; outcome: Outcome }

async function attempt(intent: GroupIntent): Promise<Attempt> {
  const prefill = intent.action === 'join' ? { code: intent.code } : { name: intent.name }
  try {
    if (intent.action === 'join') {
      const joined = await joinGroup(intent.code, intent.fields)
      return {
        kind: 'done',
        outcome: { view: await afterJoin(joined.code, joined.members), problem: null },
      }
    }
    const created = await createGroup(intent.name, intent.fields)
    const view: View = created.joined
      ? await afterJoin(created.joined.code, created.joined.members)
      : { kind: 'created', code: created.code }
    return { kind: 'done', outcome: { view, problem: null } }
  } catch (error) {
    if (refused(error)) forgetIdentityTicket() // no use for the next try either
    return {
      kind: noTicket(error) || refused(error) ? 'login' : 'done',
      outcome: {
        view: { kind: 'form' },
        problem: noTicket(error)
          ? null
          : intent.action === 'join' && isNotFound(error)
            ? 'not-found'
            : 'failed',
        ...prefill,
      },
    }
  }
}

/**
 * Run the action that came back from the identity login. Without a ticket (a reload, or a
 * hand-made link) it is just the form again, filled in.
 */
export async function runIntent(intent: GroupIntent): Promise<Outcome> {
  return (await attempt(intent)).outcome
}

/**
 * Join or create from the form. With a usable identity ticket the action runs here and its
 * outcome is returned; otherwise (or when the backend refuses the ticket) the page leaves for
 * the identity login and this resolves to null.
 */
export async function startGroupAction(
  intent: GroupIntent,
  navigate?: (url: string) => void,
): Promise<Outcome | null> {
  if (hasIdentityTicket()) {
    const result = await attempt(intent)
    if (result.kind === 'done') return result.outcome
  }
  await reauthForIdentity(`/groups${intentHash(intent)}`, navigate)
  return null
}
