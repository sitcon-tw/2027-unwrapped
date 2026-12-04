// Universe twin (story 2.6): the StoryServices twin actions against /v1/twins.
//
// State machine (TwinState): not-joined -> joining -> waiting | matched | error;
// waiting -> matched on refresh; any -> declined via declineTwin (session only);
// waiting/matched -> not-joined after leaveTwin or when the server no longer knows the id.
// Persistence: the id and delete token live only in the 'twin' upload record
// (sessionStorage, inside its delete link). Feature off or offline is reported as an
// `error` state with a FEATURE_OFF problem, and the API is not called.

import type { TwinJoinRequest, TwinState, UploadRecord } from '@unwrapped/model'

import { declineTwin as rememberDecline, store } from '../data/store'
import { deleteTokenOf, forgetUpload, recordUpload } from '../data/uploads'
import { getApi } from './backend'
import { call } from './client'
import { ApiError } from './problem'
import type { components } from './schema.gen'

type TwinMatch = components['schemas']['TwinMatch']

const PROBLEMS = 'https://unwrapped.sitcon.org/problems/'
/** Client-side problem types for states that never reached the server. */
export const TWIN_PROBLEM = {
  /** Backend offline, unconfirmed, or `features.twins` is false. */
  featureOff: `${PROBLEMS}feature-off`,
  /** The 18+ box was not ticked. */
  ageNotConfirmed: `${PROBLEMS}client-age-not-confirmed`,
  /** The request does not satisfy the TwinJoin schema. */
  invalid: `${PROBLEMS}client-validation`,
  /** No twin id / delete token in this session. */
  notJoined: `${PROBLEMS}client-not-joined`,
} as const

function setTwin(state: TwinState): TwinState {
  store.setState({ twin: { state } })
  return state
}

/** True when the backend is online and offers twins. */
export function twinsAvailable(): boolean {
  const b = store.getState().backend
  return b.status === 'online' && b.features.twins && getApi() !== null
}

function twinRecord(id?: string): UploadRecord | null {
  const items = store.getState().uploads.items.filter((r) => r.kind === 'twin')
  return (id ? items.find((r) => r.id === id) : items.at(-1)) ?? null
}

function fromMatch(id: string, m: TwinMatch): TwinState {
  if (m.status === 'matched' && m.match) {
    return {
      status: 'matched',
      id,
      match: {
        city: m.match.city,
        giftCommand: m.match.gift_command,
        similarity: m.match.similarity,
      },
    }
  }
  return { status: 'waiting', id }
}

function problemOf(error: unknown): string {
  return error instanceof ApiError ? error.problem.type : TWIN_PROBLEM.invalid
}

function validRequest(req: TwinJoinRequest): boolean {
  return (
    Array.isArray(req.vector) &&
    req.vector.length === 32 &&
    req.vector.every((v) => Number.isInteger(v) && v >= -32768 && v <= 32767) &&
    typeof req.city === 'string' &&
    /^[A-Z]{3}$/.test(req.city) &&
    Number.isInteger(req.giftCommand) &&
    req.giftCommand >= 0 &&
    req.giftCommand <= 65535
  )
}

/**
 * POST /v1/twins. Refuses locally, without any request, when the user did not confirm 18+,
 * the request is malformed, or twins are unavailable. Records the upload on success.
 */
export async function joinTwin(req: TwinJoinRequest): Promise<TwinState> {
  if ((req as { ageConfirmed?: unknown }).ageConfirmed !== true) {
    return setTwin({ status: 'error', problem: TWIN_PROBLEM.ageNotConfirmed })
  }
  if (!validRequest(req)) return setTwin({ status: 'error', problem: TWIN_PROBLEM.invalid })
  const api = getApi()
  if (!api || !twinsAvailable())
    return setTwin({ status: 'error', problem: TWIN_PROBLEM.featureOff })
  setTwin({ status: 'joining' })
  try {
    const joined = await call(
      api.POST('/v1/twins', {
        body: {
          vector: req.vector,
          age_confirmed: true,
          city: req.city,
          gift_command: req.giftCommand,
        },
      }),
    )
    recordUpload({ id: joined.id, kind: 'twin', deleteToken: joined.delete_token })
    return setTwin(fromMatch(joined.id, joined))
  } catch (error) {
    return setTwin({ status: 'error', problem: problemOf(error) })
  }
}

function credentials(): { id: string; token: string } | null {
  const s = store.getState().twin.state
  const rec = twinRecord('id' in s ? s.id : undefined)
  const token = rec ? deleteTokenOf(rec) : null
  return rec && token ? { id: rec.id, token } : null
}

/** GET /v1/twins/{id} with the delete token. A 404 means it was purged: back to not-joined. */
export async function refreshTwin(): Promise<TwinState> {
  const current = store.getState().twin.state
  const cred = credentials()
  if (!cred) return current.status === 'declined' ? current : setTwin({ status: 'not-joined' })
  const api = getApi()
  if (!api || !twinsAvailable())
    return setTwin({ status: 'error', problem: TWIN_PROBLEM.featureOff })
  try {
    const m = await call(
      api.GET('/v1/twins/{id}', {
        params: { path: { id: cred.id } },
        headers: { authorization: `Bearer ${cred.token}` },
      }),
    )
    return setTwin(fromMatch(cred.id, m))
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.problem.status === 404 || error.problem.status === 401)
    ) {
      forgetUpload(cred.id)
      return setTwin({ status: 'not-joined' })
    }
    return setTwin({ status: 'error', problem: problemOf(error) })
  }
}

/** DELETE /v1/twins/{id}: leave matching and delete the vector, then forget the record. */
export async function leaveTwin(): Promise<TwinState> {
  const cred = credentials()
  if (!cred) return setTwin({ status: 'not-joined' })
  const api = getApi()
  if (!api) return setTwin({ status: 'error', problem: TWIN_PROBLEM.featureOff })
  try {
    await call(
      api.DELETE('/v1/twins/{id}', {
        params: { path: { id: cred.id } },
        headers: { authorization: `Bearer ${cred.token}` },
      }),
    )
  } catch (error) {
    if (!(error instanceof ApiError && error.problem.status === 404)) {
      return setTwin({ status: 'error', problem: problemOf(error) })
    }
  }
  forgetUpload(cred.id)
  return setTwin({ status: 'not-joined' })
}

/** Remember "no thanks" for this session (story skipped on replays). */
export function declineTwin(): void {
  rememberDecline()
}

/**
 * After hydrateUploads: resume a twin joined earlier in this tab as `waiting` (call
 * refreshTwin to learn the current match). A session decline wins.
 */
export function hydrateTwin(): void {
  if (store.getState().twin.state.status === 'declined') return
  const rec = twinRecord()
  if (rec) setTwin({ status: 'waiting', id: rec.id })
}
