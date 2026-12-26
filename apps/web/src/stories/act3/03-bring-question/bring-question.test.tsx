import { act3Copy } from '@unwrapped/content/copy/act3'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { buildViewModel, type ViewModel } from '@unwrapped/model'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { trackCta } from '@/analytics'
import { DEFAULT_CTA_URLS, getApi, loadDeployConfig } from '@/api/backend'
import { pregenerate } from '@/cards/compositor'
import { initialState, store, updateSlice } from '@/data/store'
import { FIXTURES, fixtureViewModel } from '@/routes/story/lab/fixtures'
import { interactiveLengths } from '@/stories/engine/timeline'

import { frames, mountAct3, services, settle, setupFrames } from '../common/player.test-helper'
import { verdictStory } from '../../act2/06b-verdict'
import { bringQuestionStory } from './index'
import { ctaHref, ctaKind } from './model'

vi.mock('@/api/backend', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/backend')>()),
  getApi: vi.fn(() => null),
}))
vi.mock('@/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/analytics')>()),
  trackCta: vi.fn(() => true),
}))
/** The app's toast manager (AppProviders mounts it above every route). */
const addToast = vi.fn()
vi.mock('@/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/ui')>()),
  useToast: () => ({ add: addToast }),
}))
vi.mock('@/cards/compositor', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/cards/compositor')>()),
  pregenerate: vi.fn(() => Promise.resolve()),
}))

const UPLOAD_ID = 'AbCdEfGhIjKlMnOp'
const DELETE_TOKEN = 'x'.repeat(43)

function fakeApi(reply: { status: number; body: unknown }) {
  const POST = vi.fn(() =>
    Promise.resolve(
      reply.status < 300
        ? { data: reply.body, response: new Response(null, { status: reply.status }) }
        : { error: reply.body, response: new Response(null, { status: reply.status }) },
    ),
  )
  vi.mocked(getApi).mockReturnValue({ POST } as unknown as ReturnType<typeof getApi>)
  return POST
}

beforeEach(() => {
  setupFrames()
  store.setState(initialState())
  updateSlice('payload', { payload: FIXTURES.full.payload })
  vi.mocked(getApi).mockReturnValue(null)
  vi.mocked(trackCta).mockClear()
  vi.mocked(pregenerate).mockClear()
  addToast.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  store.setState(initialState())
})

const at = (iso: string): ViewModel =>
  buildViewModel(FIXTURES.full.payload, FIXTURES.full.github, {
    now: new Date(iso),
  })
const full = at('2026-12-20T12:00:00+08:00')

const lengths = interactiveLengths({ kind: 'interactive', ...bringQuestionStory.interactive })

/** A draft question in selections before mounting, as a replay would have; null for none. */
async function mountQuestion(vm: ViewModel = full, wall = true, draft: string | null = '為什麼？') {
  updateSlice('selections', { question: draft })
  const p = await mountAct3([bringQuestionStory], vm, services({ questions: wall }))
  expect(p.item()).toBe('bring-your-question')
  frames(lengths.introMs)
  await settle()
  return p
}

const input = () => screen.getByLabelText(act3Copy.questionPlaceholder.text)
const takeCards = () => screen.getByRole('button', { name: act3Copy.ctaCards.text })

describe('3.3 bring your question', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', true],
    ['sparse', true],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(bringQuestionStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('starts empty and writes what is typed to selections, capped at 80', async () => {
    await mountQuestion(full, true, null)
    expect((input() as HTMLInputElement).value).toBe('')
    fireEvent.change(input(), { target: { value: '為什麼？' } })
    expect(store.getState().selections.question).toBe('為什麼？')
    fireEvent.change(input(), { target: { value: '問'.repeat(100) } })
    expect([...store.getState().selections.question!]).toHaveLength(80)
  })

  it('sends nothing unless the wall box is ticked', async () => {
    const POST = fakeApi({ status: 201, body: {} })
    const p = await mountQuestion()
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false')
    fireEvent.click(takeCards())
    await settle()
    expect(POST).not.toHaveBeenCalled()
    // No reveal: straight on to the next story.
    expect(p.onEnd).toHaveBeenCalledOnce()
    expect(store.getState().uploads.items).toHaveLength(0)
  })

  it('offers no wall box when the backend has no question wall', async () => {
    await mountQuestion(full, false)
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('ticked: posts the question once, keeps the delete link in memory, shows the toast', async () => {
    let reply!: () => void
    const POST = vi.fn(
      () =>
        new Promise((resolve) => {
          reply = () =>
            resolve({
              data: { id: UPLOAD_ID, delete_token: DELETE_TOKEN, status: 'pending' },
              response: new Response(null, { status: 201 }),
            })
        }),
    )
    vi.mocked(getApi).mockReturnValue({ POST } as unknown as ReturnType<typeof getApi>)
    const p = await mountQuestion()
    fireEvent.change(input(), { target: { value: '  為什麼‮要寫測試？ ' } })
    fireEvent.click(screen.getByRole('checkbox'))
    await settle()
    expect(store.getState().selections.questionToWall).toBe(true)
    expect(screen.getByText(optinCopy.wallReviewed.text, { exact: false })).toBeTruthy()
    fireEvent.click(takeCards())
    await settle()
    expect(POST).toHaveBeenCalledOnce()
    expect(POST).toHaveBeenCalledWith('/v1/questions', {
      body: { text: '為什麼 要寫測試？', source: 'story' },
    })
    // On its way: the button says it is working and the story waits for the answer.
    expect(takeCards().getAttribute('aria-busy')).toBe('true')
    expect(takeCards()).toHaveProperty('disabled', true)
    fireEvent.click(takeCards())
    expect(POST).toHaveBeenCalledOnce()
    expect(p.onEnd).not.toHaveBeenCalled()
    reply()
    await settle()
    // Sent: the app's toast confirms it (it outlives this page) and the story moves on at once.
    expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: optinCopy.wallSent.text })
    expect(p.onEnd).toHaveBeenCalledOnce()
    const [record] = store.getState().uploads.items
    expect(record?.kind).toBe('question')
    expect(record?.deleteLink).toContain(`#del=${UPLOAD_ID}.${DELETE_TOKEN}`)
    expect(JSON.stringify({ ...localStorage })).not.toContain(DELETE_TOKEN)
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(DELETE_TOKEN)
  })

  it('the send button sends the ticked question and stays; take-cards then only moves on', async () => {
    const POST = fakeApi({
      status: 201,
      body: { id: UPLOAD_ID, delete_token: DELETE_TOKEN, status: 'pending' },
    })
    const p = await mountQuestion()
    expect(screen.queryByRole('button', { name: optinCopy.wallSend.text })).toBeNull()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: optinCopy.wallSend.text }))
    await settle()
    expect(POST).toHaveBeenCalledOnce()
    expect(screen.getByText(optinCopy.wallQueued.text)).toBeTruthy()
    expect(screen.queryByRole('button', { name: optinCopy.wallSend.text })).toBeNull()
    expect(p.onEnd).not.toHaveBeenCalled()
    fireEvent.click(takeCards())
    await settle()
    expect(POST).toHaveBeenCalledOnce()
    expect(p.onEnd).toHaveBeenCalledOnce()
  })

  it('a failure without a server detail still says so', async () => {
    fakeApi({ status: 500, body: null })
    await mountQuestion()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: optinCopy.wallSend.text }))
    await settle()
    expect(screen.getByRole('alert').textContent).toBeTruthy()
    expect(screen.getByRole('button', { name: optinCopy.wallSend.text })).toBeTruthy()
  })

  it('429: shows the server detail and stays so the user can retry or untick', async () => {
    const detail = '問題牆正忙，請稍後再試'
    fakeApi({ status: 429, body: { type: 'about:blank', title: 'Too Many', status: 429, detail } })
    const p = await mountQuestion()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(takeCards())
    await settle()
    expect(screen.getByRole('alert').textContent).toBe(detail)
    expect(addToast).not.toHaveBeenCalled()
    frames(lengths.revealMs + 200)
    await settle()
    expect(p.onEnd).not.toHaveBeenCalled()
    expect(store.getState().uploads.items).toHaveLength(0)
  })

  it('409: shows the server detail as text and moves on (already queued)', async () => {
    const detail = '<b>這個問題十分鐘內已送出過</b>'
    fakeApi({ status: 409, body: { type: 'about:blank', title: 'Conflict', status: 409, detail } })
    const p = await mountQuestion()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(takeCards())
    await settle()
    // The detail goes to the toast as a plain string title (React renders it as text).
    expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: detail })
    expect(p.onEnd).toHaveBeenCalledOnce()
  })

  it('skip moves on without sending', async () => {
    const POST = fakeApi({ status: 201, body: {} })
    const p = await mountQuestion()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: act3Copy.questionSkip.text }))
    expect(screen.queryByText(optinCopy.wallQueued.text)).toBeNull()
    await settle()
    expect(POST).not.toHaveBeenCalled()
    expect(p.onEnd).toHaveBeenCalledOnce()
  })

  it('switches the CTA from CFP to tickets at 2027-01-16 00:00 Taipei', () => {
    expect(ctaKind(at('2027-01-15T23:59:59+08:00'))).toBe('cfp')
    expect(ctaKind(at('2027-01-16T00:00:00+08:00'))).toBe('tickets')
    expect(ctaHref('cfp')).toBe(
      `${DEFAULT_CTA_URLS.cfpUrl}?utm_source=unwrapped&utm_medium=card&utm_content=cta`,
    )
    expect(ctaHref('tickets')).toBe(
      `${DEFAULT_CTA_URLS.ticketsUrl}?utm_source=unwrapped&utm_medium=card&utm_content=cta`,
    )
  })

  it('renders the CFP before the deadline and tickets after; a click counts cta_click', async () => {
    await mountQuestion(at('2027-01-10T12:00:00+08:00'))
    let link = document.querySelector<HTMLAnchorElement>('a[data-cta]')!
    expect(link.dataset.cta).toBe('cfp')
    expect(link.textContent).toContain(act3Copy.ctaSubmit.text)
    expect(link.textContent).toContain(act3Copy.ctaSubmitDeadline.text)
    expect(link.rel).toBe('noopener')
    fireEvent.click(link)
    expect(trackCta).toHaveBeenCalledWith('cfp')
    cleanup()
    setupFrames()
    await mountQuestion(at('2027-02-01T12:00:00+08:00'))
    link = document.querySelector<HTMLAnchorElement>('a[data-cta]')!
    expect(link.dataset.cta).toBe('tickets')
    expect(link.textContent).toBe(act3Copy.ctaTicket.text)
    expect(link.href).toContain(DEFAULT_CTA_URLS.ticketsUrl)
    fireEvent.click(link)
    expect(trackCta).toHaveBeenLastCalledWith('tickets')
  })

  it('reads the CTA URLs from config.json, https only', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        Response.json({
          allowedBackends: [],
          cfpUrl: 'https://example.org/cfp',
          ticketsUrl: 'http://example.org/tickets',
        }),
      ),
    )
    const config = await loadDeployConfig(false)
    expect(config?.cfpUrl).toBe('https://example.org/cfp')
    expect(config?.ticketsUrl).toBe(DEFAULT_CTA_URLS.ticketsUrl)
  })

  it('pregenerates the cards only once the story is on screen', async () => {
    // Any story right before 3.3 will do; the verdict, kept in act 3 here so no act card sits
    // between them (in the real order X3 does).
    const before = { ...verdictStory, act: 3 as const }
    const p = await mountAct3([before, bringQuestionStory], full, services())
    expect(p.item()).toBe('agent-verdict')
    // The next story mounts hidden once the switch has settled (P3).
    await waitFor(
      () => expect(document.querySelector('[data-preload="bring-your-question"]')).not.toBeNull(),
      { timeout: 3000 },
    )
    expect(pregenerate).not.toHaveBeenCalled()
    const verdict = interactiveLengths({ kind: 'interactive', ...verdictStory.interactive })
    frames(verdict.introMs)
    await settle()
    fireEvent.click(screen.getAllByRole('radio')[0]!)
    frames(verdict.revealMs + 200)
    await settle()
    expect(p.item()).toBe('bring-your-question')
    expect(pregenerate).toHaveBeenCalledOnce()
    const jobs = vi.mocked(pregenerate).mock.calls[0]![0]
    expect(jobs.map((j) => j.template.kind).sort()).toEqual(['A', 'B', 'C', 'LEAK'])
    expect(jobs.every((j) => j.size === '9x16')).toBe(true)
  })

  it('shares the theme line, the question when written, date and venue', () => {
    expect(bringQuestionStory.shareFrame!(full).data.support).toHaveLength(2)
    updateSlice('selections', { question: '為什麼？' })
    const frame = bringQuestionStory.shareFrame!(full)
    expect(frame.data.hero).toBe(act3Copy.bringQuestion.text)
    expect(frame.data.support).toEqual(['為什麼？', expect.any(String), expect.any(String)])
  })
})
