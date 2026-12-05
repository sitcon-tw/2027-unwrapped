import { act3Copy } from '@unwrapped/content/copy/act3'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { quizCopy } from '@unwrapped/content/copy/quiz'
import { optionOrder } from '@unwrapped/model'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getApi } from '@/api/backend'
import { initialState, store, updateSlice } from '@/data/store'

import { QuizFlow } from './route'

const navigate = vi.fn()
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigate,
}))
vi.mock('@/api/backend', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/backend')>()),
  getApi: vi.fn(() => null),
}))

const SEED = 0x2a2a2a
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

/** Let the 400ms hold and the 220ms page exit run. */
async function pass(ms = 700) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const step = () => document.querySelector('[data-step]')?.getAttribute('data-step')
const progress = () => document.querySelector('[data-progress]')?.textContent
const joke = () => document.querySelector('[data-joke]')

async function start() {
  render(<QuizFlow />)
  fireEvent.click(screen.getByRole('button', { name: quizCopy.introStart.text }))
  await pass(400)
}

async function pick(letter: string) {
  const card = document.querySelector(`[data-option="${letter}"]`)!
  fireEvent.click(card)
  await pass()
}

beforeEach(() => {
  // Fake clock for the 400ms hold and Motion's frames (rAF + performance.now).
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'Date',
    ],
  })
  store.setState(initialState())
  vi.spyOn(Math, 'random').mockReturnValue(SEED / 2 ** 31)
  vi.mocked(getApi).mockReturnValue(null)
  navigate.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  store.setState(initialState())
})

describe('/quiz', () => {
  it('opens with the 42 claim; Q1 says 1 / 42, Q2 says 2 / 13 with the joke, Q3 drops it', async () => {
    render(<QuizFlow />)
    expect(screen.getByText(quizCopy.introCount.text)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: quizCopy.introStart.text }))
    await pass(400)

    expect(step()).toBe('q1')
    expect(progress()).toBe('1 / 42')
    expect(joke()).toBeNull()

    await pick('a')
    expect(step()).toBe('q2')
    expect(progress()).toBe('2 / 13')
    expect(joke()?.textContent).toBe(quizCopy.jokeNote.text)

    await pick('c')
    expect(step()).toBe('q3')
    expect(progress()).toBe('3 / 13')
    await pass(300)
    expect(joke()).toBeNull()
  }, 15_000)

  it('shows the options in the seeded order', async () => {
    await start()
    const shown = [...document.querySelectorAll('[data-option]')].map((e) =>
      e.getAttribute('data-option'),
    )
    expect(shown).toEqual(optionOrder(SEED, 1))
  })

  it('goes back to change an answer; back from Q1 is the intro', async () => {
    await start()
    await pick('a')
    expect(step()).toBe('q2')
    fireEvent.click(screen.getByRole('button', { name: flowCopy.back.text }))
    await pass(400)
    expect(step()).toBe('q1')
    // Back on Q1 after the reveal: the bar stays honest, the answer is still checked.
    expect(progress()).toBe('1 / 13')
    expect(document.querySelector('[data-option="a"]')?.getAttribute('aria-checked')).toBe('true')
    await pick('c')
    expect(store.getState().quiz.answers[1]).toBe('c')
    fireEvent.click(screen.getByRole('button', { name: flowCopy.back.text }))
    await pass(400)
    fireEvent.click(screen.getByRole('button', { name: flowCopy.back.text }))
    await pass(400)
    expect(step()).toBe('intro')
  }, 15_000)

  it('writes answers keyed 1..12 as a..d, scores, and keeps question 13 for card C', async () => {
    await start()
    const picks = ['a', 'b', 'c', 'd', 'a', 'b', 'c', 'd', 'a', 'b', 'c', 'd']
    for (const p of picks) await pick(p)
    expect(step()).toBe('q13')
    expect(progress()).toBe('13 / 13')
    expect(store.getState().quiz.answers).toEqual(
      Object.fromEntries(picks.map((p, i) => [i + 1, p])),
    )

    fireEvent.change(screen.getByLabelText(act3Copy.questionPlaceholder.text), {
      target: { value: 'Why 42?' },
    })
    fireEvent.click(screen.getByRole('button', { name: quizCopy.submit.text }))
    await pass(400)

    const r = store.getState().quiz.result!
    // energy a,b,c → H; detail d,a,b → D; tone c,d,a → F; process b,c,d → I
    expect(r).toMatchObject({ type: 'HDFI', question: 'Why 42?', seed: SEED })
    expect(store.getState().selections.question).toBe('Why 42?')
    expect(step()).toBe('result')
    expect(document.querySelector('[data-code]')?.getAttribute('data-code')).toBe('HDFI')

    fireEvent.click(screen.getByRole('button', { name: quizCopy.resultToCards.text }))
    expect(navigate).toHaveBeenCalledWith({ to: '/cards' })
  }, 30_000)
})

describe('question 13 and the wall', () => {
  async function toFinal() {
    await start()
    for (let n = 0; n < 12; n++) await pick('a')
    expect(step()).toBe('q13')
  }

  it('sends nothing unless ticked', async () => {
    updateSlice('backend', { features: { ...initialState().backend.features, questions: true } })
    const POST = fakeApi({ status: 201, body: { id: UPLOAD_ID, delete_token: DELETE_TOKEN } })
    await toFinal()
    fireEvent.change(screen.getByLabelText(act3Copy.questionPlaceholder.text), {
      target: { value: 'Why?' },
    })
    fireEvent.click(screen.getByRole('button', { name: quizCopy.submit.text }))
    await pass(400)
    expect(POST).not.toHaveBeenCalled()
    expect(step()).toBe('result')
  }, 30_000)

  it('ticked: POST /v1/questions with source quiz, then the result', async () => {
    updateSlice('backend', { features: { ...initialState().backend.features, questions: true } })
    const POST = fakeApi({ status: 201, body: { id: UPLOAD_ID, delete_token: DELETE_TOKEN } })
    await toFinal()
    fireEvent.change(screen.getByLabelText(act3Copy.questionPlaceholder.text), {
      target: { value: 'Why?' },
    })
    await pass(300)
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: quizCopy.submit.text }))
    await pass(400)
    expect(POST).toHaveBeenCalledWith('/v1/questions', { body: { text: 'Why?', source: 'quiz' } })
    expect(store.getState().uploads.items).toHaveLength(1)
    expect(step()).toBe('result')
  }, 30_000)

  it.each([409, 429])(
    '%i shows the server detail and stays',
    async (status) => {
      updateSlice('backend', { features: { ...initialState().backend.features, questions: true } })
      fakeApi({
        status,
        body: { type: 'about:blank', title: 'T', status, detail: `detail ${status}` },
      })
      await toFinal()
      fireEvent.change(screen.getByLabelText(act3Copy.questionPlaceholder.text), {
        target: { value: 'Why?' },
      })
      await pass(300)
      fireEvent.click(screen.getByRole('checkbox'))
      fireEvent.click(screen.getByRole('button', { name: quizCopy.submit.text }))
      await pass(300)
      expect(screen.getByRole('alert').textContent).toBe(`detail ${status}`)
      expect(step()).toBe('q13')
    },
    30_000,
  )

  it('skip: no question, result still shown', async () => {
    await toFinal()
    fireEvent.click(screen.getByRole('button', { name: quizCopy.q13Skip.text }))
    await pass(400)
    expect(store.getState().quiz.result).toMatchObject({ type: 'HDMJ', question: null })
    expect(step()).toBe('result')
  }, 30_000)
})
