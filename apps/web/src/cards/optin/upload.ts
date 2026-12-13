// README card and link preview opt-in (C6b): POST /v1/cards with only the fields drawn on the
// card, after the user ticked the box (PLAN 伺服器只存這些). The one-time delete token goes into
// the in-memory upload record and the delete link shown to the user; never into Web Storage
// (PLAN-impl §2.5, T1 F-WEB-2). Cards are not bound to a GitHub identity (coordinator, C6b).

import type { UploadRecord, ViewModel } from '@unwrapped/model'

import { withUtm } from '@/analytics'
import { getApi } from '@/api/backend'
import { call } from '@/api/client'
import { ApiError } from '@/api/problem'
import type { components } from '@/api/schema.gen'
import { store } from '@/data/store'
import { frontendBase, recordUpload } from '@/data/uploads'

export type CardCreate = components['schemas']['CardCreate']
type UtmContent = NonNullable<CardCreate['utm_content']>

/** The verdict limit of CardCreate (PLAN: 每句不超過 40 字), in graphemes. */
export const VERDICT_MAX = 40

/**
 * What would be uploaded; null when the cards have no persona from agent data to put on the
 * README card (a persona from a web AI's memory is its view, not the agent persona the README
 * card claims).
 */
export interface ReadmeFields {
  persona: string
  basis: 'data'
  celebrityId: string | null
  /**
   * The verdict chosen for card C, else the one for the Chat card; null when there is neither
   * (own question, quiz).
   */
  verdict: string | null
  verdictAgent: number | null
}

function graphemes(text: string): number {
  return [...new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }).segment(text)].length
}

/** The README card's fields from the view model: persona code, celebrity id, the verdict. */
export function readmeFields(vm: ViewModel): ReadmeFields | null {
  const b = vm.cards.B
  if (!b.ok || b.value.basis !== 'data') return null
  const celeb = vm['celebrity-match']
  const c = vm.cards.C
  const chat = vm.cards.CHAT
  const fits = (text: string | null | undefined): text is string =>
    !!text && graphemes(text) <= VERDICT_MAX
  // The agent's verdict (card C); else the web AI's (the Chat card), which has no agent id.
  const agentVerdict = c.ok && c.value.basis === 'agent' && fits(c.value.text) ? c.value.text : null
  const verdict = agentVerdict ?? (chat.ok && fits(chat.value.text) ? chat.value.text : null)
  return {
    persona: b.value.code,
    basis: 'data',
    celebrityId: celeb.ok ? (celeb.value.matches[0]?.celebrityId ?? null) : null,
    verdict,
    verdictAgent: agentVerdict ? (vm.meta.verdictAgent?.id ?? null) : null,
  }
}

/** utm_content for the card the user was looking at; the README card's own otherwise. */
export function utmContentFor(card: string | undefined): UtmContent {
  switch (card) {
    case 'A':
      return 'card-a'
    case 'B':
      return 'card-b'
    case 'C':
    case 'CHAT':
      // The Chat card is card C's layout; the API knows only the four kinds.
      return 'card-c'
    default:
      return 'card-readme'
  }
}

/**
 * The POST body. The verdict is sent only when the user ticked it; the display name never is
 * (the README card does not draw it). Celebrity by id only: the server looks the name up.
 */
export function buildCardRequest(
  fields: ReadmeFields,
  opts: { withVerdict: boolean; card?: string | undefined },
): CardCreate {
  const body: CardCreate = {
    card_kind: 'readme',
    persona: fields.persona,
    persona_basis: fields.basis,
    utm_content: utmContentFor(opts.card),
  }
  if (fields.celebrityId) body.celebrity_id = fields.celebrityId
  if (opts.withVerdict && fields.verdict) {
    body.verdict = fields.verdict
    if (fields.verdictAgent !== null) body.verdict_agent = fields.verdictAgent
  }
  return body
}

/** Where the README card links to: the frontend, counted as utm_medium=readme. */
export function readmeTarget(frontend: string = frontendBase()): string {
  return withUtm(frontend, { source: 'unwrapped', medium: 'readme', content: 'card-readme' })
}

/** `[![alt](readme.svg)](frontend?utm…)` for a GitHub profile README. */
export function readmeMarkdown(readmeUrl: string, frontend: string = frontendBase()): string {
  return `[![SITCON 2027 Unwrapped](${readmeUrl})](${readmeTarget(frontend)})`
}

export interface UploadedCard {
  record: UploadRecord
  markdown: string
  shareUrl: string
  deleteLink: string
}

export type UploadResult =
  | { kind: 'done'; card: UploadedCard }
  /** No usable backend, or it does not offer cards: nothing was sent. */
  | { kind: 'off' }
  | { kind: 'error'; status: number }

/** True when the current backend is online and offers cards. */
export function cardsAvailable(): boolean {
  const b = store.getState().backend
  return b.status === 'online' && b.features.cards && getApi() !== null
}

/** POST /v1/cards; on success remember the upload (memory only) and build what to show. */
export async function uploadReadmeCard(body: CardCreate): Promise<UploadResult> {
  const api = getApi()
  if (!api || !cardsAvailable()) return { kind: 'off' }
  try {
    const created = await call(api.POST('/v1/cards', { body }))
    const record = recordUpload({ id: created.id, kind: 'card', deleteToken: created.delete_token })
    return {
      kind: 'done',
      card: {
        record,
        markdown: readmeMarkdown(created.readme_url),
        shareUrl: created.share_url,
        deleteLink: record.deleteLink,
      },
    }
  } catch (error) {
    return { kind: 'error', status: error instanceof ApiError ? error.problem.status : 0 }
  }
}
