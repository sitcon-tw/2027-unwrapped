/**
 * Question 13 to the wall: POST /v1/questions with `source: 'quiz'` (B6b), only after the user
 * ticked the box. The delete token goes into the in-memory upload record only (its link is shown
 * on /me), never into Web Storage.
 */
import { getApi } from '@/api/backend'
import { call } from '@/api/client'
import { ApiError } from '@/api/problem'
import { recordUpload } from '@/data/uploads'
import { safeText } from '@/stories/act3/common/text'

/** The question's length limit (QuestionSubmit: <= 80 graphemes). */
export const QUESTION_MAX = 80
/** Server details are untrusted too: shown as text, at most this long. */
const DETAIL_MAX = 80

export type WallResult =
  | { kind: 'sent' }
  /** 409: the same question within 10 minutes; it is already in the queue. */
  | { kind: 'duplicate'; detail: string | null }
  /** 429: the queue is busy; try again later. */
  | { kind: 'busy'; detail: string | null }
  | { kind: 'error'; detail: string | null }
  /** No usable backend: nothing was sent. */
  | { kind: 'off' }

function detailOf(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  const text = error.problem.detail ?? error.problem.title
  return text ? safeText(text, DETAIL_MAX) || null : null
}

export async function sendToWall(raw: string): Promise<WallResult> {
  const text = safeText(raw, QUESTION_MAX)
  const api = getApi()
  if (!api || !text) return { kind: 'off' }
  try {
    const created = await call(api.POST('/v1/questions', { body: { text, source: 'quiz' } }))
    recordUpload({ id: created.id, kind: 'question', deleteToken: created.delete_token })
    return { kind: 'sent' }
  } catch (error) {
    const status = error instanceof ApiError ? error.problem.status : 0
    const detail = detailOf(error)
    if (status === 409) return { kind: 'duplicate', detail }
    if (status === 429) return { kind: 'busy', detail }
    return { kind: 'error', detail }
  }
}
