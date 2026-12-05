// What /groups uploads, and how it survives the GitHub login.
//
// Joining sends exactly three fields (C7 spec): the persona type, the commit count and the most
// asked question type. Creating and joining both need a GitHub identity, and that login is a
// full-page OAuth round trip: the year data in memory is gone when the user comes back. So,
// before leaving, the action and only those fields (plus the group code or name) go into the
// returnTo URL's hash (coordinator decision, 2026-12-05). Back on /groups the hash is read
// once, validated, and scrubbed from the address bar at once.

import { type Payload, PayloadKey, SemanticKey } from '@unwrapped/codec'
import type { QuizResult, ViewModel } from '@unwrapped/model'

export interface JoinFields {
  /** Persona code, e.g. HDMI. */
  persona: string
  commits: number
  /** codes.json `question` id; null without semantic data. */
  question: number | null
}

export type GroupIntent =
  | { action: 'join'; code: string; fields: JoinFields }
  /** Create, then join the creator with the same identity when `fields` exist. */
  | { action: 'create'; name: string; fields: JoinFields | null }

export const GROUP_CODE = /^[a-z]+-[a-z]+-[0-9]{2}$/
const PERSONA = /^[HL][DA][MF][IJ]$/
const MAX_COMMITS = 1_000_000
const MAX_CODE_ID = 65_535
export const MAX_NAME = 40

const segmenter = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })

/** A group name as typed: trimmed, 1–40 graphemes, no control characters; else null. */
export function cleanName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim()
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (!name || /[\u0000-\u001f\u007f]/.test(name)) return null
  return Array.from(segmenter.segment(name)).length <= MAX_NAME ? name : null
}

/** A group code as typed: lower-cased and trimmed; null unless it matches the contract. */
export function cleanCode(raw: string): string | null {
  const code = raw.trim().toLowerCase()
  return GROUP_CODE.test(code) ? code : null
}

function validFields(f: JoinFields): boolean {
  return (
    PERSONA.test(f.persona) &&
    Number.isInteger(f.commits) &&
    f.commits >= 0 &&
    f.commits <= MAX_COMMITS &&
    (f.question === null ||
      (Number.isInteger(f.question) && f.question >= 0 && f.question <= MAX_CODE_ID))
  )
}

// ---------------------------------------------------------------------------
// From the data in memory

/** Most counted question type in the payload's semantic module; null without it. */
export function topQuestionType(payload: Payload | null): number | null {
  const counts = payload?.[PayloadKey.semantic]?.[SemanticKey.questions]
  if (!counts?.length) return null
  let best: readonly [number, number] | null = null
  for (const entry of counts) if (!best || entry[1] > best[1]) best = entry
  return best ? best[0] : null
}

/**
 * The three fields to upload, from the year data (or the quiz alone: commits 0, no question
 * type). Null when there is nothing to join with.
 */
export function joinFields(
  vm: ViewModel | null,
  payload: Payload | null,
  quiz: QuizResult | null,
): JoinFields | null {
  const persona = vm?.['agent-persona'].ok ? vm['agent-persona'].value.code : (quiz?.type ?? null)
  if (!persona) return null
  const year = vm?.['year-in-answers']
  const commits = year?.ok ? Math.min(MAX_COMMITS, Math.max(0, Math.round(year.value.commits))) : 0
  const fields = { persona, commits, question: topQuestionType(payload) }
  return validFields(fields) ? fields : null
}

// ---------------------------------------------------------------------------
// The hash

/** `#join=…` or `#create=…` plus the fields, for reauthForIdentity's returnTo. */
export function intentHash(intent: GroupIntent): string {
  const params = new URLSearchParams()
  if (intent.action === 'join') params.set('join', intent.code)
  else params.set('create', intent.name)
  if (intent.fields) {
    params.set('p', intent.fields.persona)
    params.set('c', String(intent.fields.commits))
    params.set('q', intent.fields.question === null ? '' : String(intent.fields.question))
  }
  return `#${params.toString()}`
}

const KEYS = new Set(['join', 'create', 'p', 'c', 'q'])

function parseInteger(value: string | null): number | null {
  return value !== null && /^[0-9]{1,7}$/.test(value) ? Number(value) : null
}

/** Parse and validate a hash; anything unexpected (extra keys, bad values) yields null. */
export function parseIntentHash(hash: string): GroupIntent | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return null
  const params = new URLSearchParams(raw)
  for (const key of params.keys()) if (!KEYS.has(key)) return null
  for (const key of KEYS) if (params.getAll(key).length > 1) return null

  let fields: JoinFields | null = null
  if (params.has('p') || params.has('c') || params.has('q')) {
    const commits = parseInteger(params.get('c'))
    const q = params.get('q')
    const question = q === '' ? null : parseInteger(q)
    if (commits === null || q === null || (q !== '' && question === null)) return null
    fields = { persona: params.get('p') ?? '', commits, question }
    if (!validFields(fields)) return null
  }

  const join = params.get('join')
  const create = params.get('create')
  if (join !== null && create === null) {
    const code = join === join.toLowerCase() ? cleanCode(join) : null
    return code && fields ? { action: 'join', code, fields } : null
  }
  if (create !== null && join === null) {
    const name = cleanName(create)
    return name && name === create ? { action: 'create', name, fields } : null
  }
  return null
}

/**
 * Read the intent from the current URL once and scrub the hash from the address bar right
 * away (history.replaceState), valid or not. Later calls see nothing.
 */
export function takeIntent(loc: Location = globalThis.location): GroupIntent | null {
  const hash = loc.hash
  if (!hash || hash === '#') return null
  history.replaceState(history.state, '', `${loc.pathname}${loc.search}`)
  return parseIntentHash(hash)
}
