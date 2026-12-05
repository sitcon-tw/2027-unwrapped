import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Route, test } from '@playwright/test'

import { API, mockWorld } from './c1-mocks'

/*
 * C7 /wall, the 1920×1080 projector page.
 * - Real EventSource against a mocked stream (each response is one batch, then the stream
 *   ends, so EventSource errors and the wall reconnects and resyncs from the approved list).
 * - The DoD recording: 20 questions pushed through a scripted EventSource stand-in, with
 *   one retract; written to <worktree>/evidence/C7/wall-20-questions.webm (Chromium only).
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C7')

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  video: { mode: 'on', size: { width: 1920, height: 1080 } },
})

const CORS = { 'access-control-allow-origin': '*' }
const id = (n: number) => `wallq${String(n).padStart(6, '0')}`
const QUESTIONS = [
  '為什麼答案越多，問題也越多？',
  '如果 agent 寫的 code 有 bug，算誰的？',
  '我該不該把 side project 開源？',
  '為什麼 CSS 置中這麼難？',
  '如果沒有 Stack Overflow，我們會怎麼學程式？',
  '為什麼週五下午的 deploy 總是出事？',
  '我該不該學 Rust？',
  '為什麼 merge conflict 總在最後一刻出現？',
  '如果 AI 會寫測試，我們還要寫什麼？',
  '為什麼 README 永遠寫不完？',
  '我該不該在高中就開始參加黑客松？',
  '為什麼 vim 很難離開？',
  '如果每個人都有自己的 agent，團隊會變成什麼樣子？',
  '為什麼命名是最難的事？',
  '我該不該相信 agent 說「已經修好了」？',
  '為什麼 git rebase 讓人緊張？',
  '如果程式碼會說話，它最想抱怨什麼？',
  '為什麼 42 是答案？',
  '我該不該先寫測試再寫程式？',
  '為什麼越想快就越慢？',
]

const sse = (events: { event: string; id?: string; data: unknown }[]) =>
  events
    .map(
      (e) => `event: ${e.event}\n${e.id ? `id: ${e.id}\n` : ''}data: ${JSON.stringify(e.data)}\n\n`,
    )
    .join('')

const approved = (n: number) => ({
  id: id(n),
  text: QUESTIONS[n % QUESTIONS.length],
  approved_at: '2027-03-13T10:00:00+08:00',
})

async function json(route: Route, body: unknown) {
  await route.fulfill({ headers: { ...CORS, 'content-type': 'application/json' }, json: body })
}

test.afterEach(async ({ page }, info) => {
  const video = page.video()
  await page.close()
  if (!video || info.project.name !== 'Pixel 7') return
  mkdirSync(out, { recursive: true })
  const slug = info.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  await video.saveAs(join(out, `wall-${slug}.webm`))
})

test('only the questions and the SITCON mark are on screen; retract and resync apply', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await mockWorld(page)
  // The list the server holds: first 1 and 2; after the reconnect 2 was rejected and 3 added.
  let list = [approved(2), approved(1)]
  let streams = 0
  await page.route(`${API}/v1/questions/approved**`, (route) =>
    json(route, { items: list, next_cursor: null }),
  )
  await page.route(`${API}/v1/questions/stream`, async (route) => {
    streams++
    const body =
      streams === 1
        ? sse([
            { event: 'question', id: id(1), data: approved(1) },
            { event: 'question', id: id(2), data: approved(2) },
            { event: 'question', id: id(4), data: { ...approved(4), text: '<b>escaped</b>' } },
            { event: 'retract', data: { id: id(1) } },
          ])
        : ''
    if (streams === 1) list = [approved(3), approved(2)]
    await route.fulfill({
      headers: { ...CORS, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
      body,
    })
  })

  await page.goto('/wall')
  await expect(page.locator('[data-route="wall"]')).toBeVisible()
  // Retract from the first connection removed question 1 wherever it was.
  await expect(
    page.locator(`[data-wall-orbit="${id(1)}"], [data-wall-hero="${id(1)}"]`),
  ).toHaveCount(0, { timeout: 10_000 })
  // Untrusted text is shown as text, never as markup.
  await expect(page.locator('b')).toHaveCount(0)
  // After the reconnect the wall is rebuilt from the approved list: 3 appears, 2 stays.
  await expect.poll(() => streams, { timeout: 10_000 }).toBeGreaterThanOrEqual(2)
  await expect(page.getByText(QUESTIONS[3]!)).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText(QUESTIONS[2]!)).toBeVisible()
  await expect(page.getByText(QUESTIONS[1]!)).toHaveCount(0)

  // No other text: every text node is a question or the mark.
  const texts = await page
    .locator('[data-route="wall"] p')
    .evaluateAll((ps) => ps.map((p) => p.textContent?.trim() ?? '').filter(Boolean))
  for (const t of texts) {
    expect(t === 'SITCON' || QUESTIONS.includes(t) || t === '<b>escaped</b>').toBe(true)
  }
  await expect(page.locator('[data-wall-mark]')).toHaveText('SITCON')
})

test('twenty questions on the wall', async ({ page }, info) => {
  test.skip(info.project.name !== 'Pixel 7', 'recorded once, on Chromium')
  test.setTimeout(240_000)
  await mockWorld(page)
  await page.route(`${API}/v1/questions/approved**`, (route) =>
    json(route, { items: [], next_cursor: null }),
  )
  // A scripted EventSource: the test pushes events with window.__wallPush.
  await page.addInitScript(() => {
    type L = (e: MessageEvent<string>) => void
    class ScriptedSource {
      onopen: ((e: Event) => void) | null = null
      onerror: ((e: Event) => void) | null = null
      listeners = new Map<string, L[]>()
      constructor() {
        ;(window as unknown as { __wallSource: ScriptedSource }).__wallSource = this
        setTimeout(() => this.onopen?.(new Event('open')), 0)
      }
      addEventListener(type: string, fn: L) {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn])
      }
      close() {}
    }
    Object.assign(window, {
      EventSource: ScriptedSource,
      __wallPush(type: string, data: string) {
        const src = (window as unknown as { __wallSource?: ScriptedSource }).__wallSource
        for (const fn of src?.listeners.get(type) ?? []) fn(new MessageEvent(type, { data }))
      },
    })
  })
  const push = (type: string, data: unknown) =>
    page.evaluate(
      ([t, d]) =>
        (window as unknown as { __wallPush: (t: string, d: string) => void }).__wallPush(t!, d!),
      [type, JSON.stringify(data)],
    )

  await page.goto('/wall')
  await expect.poll(() => page.evaluate(() => '__wallSource' in window)).toBe(true)
  for (let n = 0; n < 20; n++) {
    await push('question', approved(n))
    await page.waitForTimeout(n < 4 ? 6000 : 3500)
    if (n === 9) await push('retract', { id: id(7) })
  }
  // Let the queue play out until the last one is in the middle.
  await expect(page.locator(`[data-wall-hero="${id(19)}"]`)).toBeVisible({ timeout: 120_000 })
  await page.waitForTimeout(4000)
  await page.screenshot({ path: join(out, 'wall-1920x1080.png') })
  await expect(page.locator('[data-wall-orbit]')).toHaveCount(12)
  await expect(page.locator(`[data-wall-orbit="${id(7)}"]`)).toHaveCount(0)
})
