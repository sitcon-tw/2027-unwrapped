import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { API, mockWorld } from './c1-mocks'

/*
 * C5: the 13-question quiz on /quiz against a mocked backend (questions feature on).
 *
 * - "quiz" runs always: the 42 joke's timing, a full walk to the quiz-edition cards, and the
 *   wall opt-in sending source "quiz".
 * - "C5 evidence" only with E2E_EVIDENCE=1, iPhone 15 only, written to <worktree>/evidence/C5/:
 *   videos/quiz-walkthrough.webm (real-time full walk, intro to cards) and steps/*.png.
 */

const enabled = process.env.E2E_EVIDENCE === '1'
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C5')
test.use({ video: enabled ? { mode: 'on', size: { width: 393, height: 852 } } : 'off' })

const QUESTION = '為什麼答案越多，問題也越多？'

async function mockQuestions(page: Page, posted: unknown[]) {
  await page.route(`${API}/v1/questions`, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, DELETE',
          'access-control-allow-headers': 'content-type, authorization',
        },
      })
      return
    }
    posted.push(route.request().postDataJSON())
    await route.fulfill({
      status: 201,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'AbCdEfGhIjKlMnOp', delete_token: 'x'.repeat(43) }),
    })
  })
}

const step = (page: Page) => page.locator('[data-step]')
const progress = (page: Page) => page.locator('[data-progress]')

/** Pick the option shown first and wait for the next page. */
async function pickFirst(page: Page, n: number, linger = 800) {
  await expect(step(page)).toHaveAttribute('data-step', `q${n}`)
  const first = page.getByRole('radio').first()
  await expect(first).toBeVisible()
  // Let the options finish entering (240ms + 3 × 60ms stagger + 480ms).
  await page.waitForTimeout(linger)
  await first.click()
  await expect(step(page)).toHaveAttribute('data-step', n === 12 ? 'q13' : `q${n + 1}`)
}

test.describe('quiz', () => {
  test('42 joke, full walk, wall opt-in, quiz-edition cards', async ({ page }) => {
    // Thirteen pages at reading pace: ~1.5s each, more on a loaded machine.
    test.setTimeout(90_000)
    const posted: unknown[] = []
    await mockWorld(page)
    await mockQuestions(page, posted)
    await page.goto('/quiz')

    await expect(page.getByText('本測驗共 42 題')).toBeVisible()
    await page.getByRole('button', { name: '開始' }).click()

    await expect(progress(page)).toHaveText('1 / 42')
    await expect(page.locator('[data-joke]')).toHaveCount(0)
    await pickFirst(page, 1)
    await expect(progress(page)).toHaveText('2 / 13')
    await expect(page.locator('[data-joke]')).toHaveText('開玩笑的，6 + 7 = 13。')
    await pickFirst(page, 2)
    await expect(progress(page)).toHaveText('3 / 13')
    await expect(page.locator('[data-joke]')).toHaveCount(0)
    for (let n = 3; n <= 12; n++) await pickFirst(page, n)

    await expect(progress(page)).toHaveText('13 / 13')
    await page.getByLabel('你最想問的問題').fill(QUESTION)
    await page.getByRole('checkbox').click()
    await page.getByRole('button', { name: '看結果' }).click()

    await expect(step(page)).toHaveAttribute('data-step', 'result')
    await expect(page.getByText('問卷版')).toBeVisible()
    expect(posted).toEqual([{ text: QUESTION, source: 'quiz' }])

    await page.getByRole('button', { name: '拿走我的卡' }).click()
    await expect(page.locator('main[data-route="cards"]')).toBeVisible()
  })
})

test.describe('C5 evidence', () => {
  test.skip(!enabled, 'set E2E_EVIDENCE=1 to record evidence')
  // eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures pattern
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'iPhone 15', 'evidence is recorded on iPhone 15')
  })

  test('full walk-through on iPhone 15', async ({ page }) => {
    test.setTimeout(240_000)
    const posted: unknown[] = []
    mkdirSync(join(out, 'steps'), { recursive: true })
    mkdirSync(join(out, 'videos'), { recursive: true })
    const shot = (name: string) => page.screenshot({ path: join(out, 'steps', `${name}.png`) })

    await mockWorld(page)
    await mockQuestions(page, posted)
    await page.goto('/quiz')
    await expect(page.getByText('本測驗共 42 題')).toBeVisible()
    await page.waitForTimeout(1200)
    await shot('00-intro')
    await page.getByRole('button', { name: '開始' }).click()

    for (let n = 1; n <= 12; n++) {
      await expect(step(page)).toHaveAttribute('data-step', `q${n}`)
      await page.waitForTimeout(n <= 2 ? 1400 : 900)
      if (n <= 3) await shot(`q${String(n).padStart(2, '0')}`)
      // Vary the answers so the axes are not all at one end.
      await page
        .getByRole('radio')
        .nth(n % 4)
        .click()
      if (n === 4) {
        // Change an answer: back to Q4 and pick again.
        await expect(step(page)).toHaveAttribute('data-step', 'q5')
        await page.waitForTimeout(700)
        await page.getByRole('button', { name: '上一步' }).click()
        await expect(step(page)).toHaveAttribute('data-step', 'q4')
        await page.waitForTimeout(700)
        await shot('q04-back')
        await page.getByRole('radio').nth(1).click()
      }
    }

    await expect(step(page)).toHaveAttribute('data-step', 'q13')
    await page.waitForTimeout(900)
    await shot('q13-empty')
    await page.getByRole('button', { name: '為什麼……？' }).click()
    await page.waitForTimeout(900)
    await page.getByLabel('你最想問的問題').fill('')
    await page.getByLabel('你最想問的問題').pressSequentially(QUESTION, { delay: 60 })
    await page.getByRole('checkbox').click()
    await page.waitForTimeout(500)
    await shot('q13-typed')
    await page.getByRole('button', { name: '看結果' }).click()

    await expect(step(page)).toHaveAttribute('data-step', 'result')
    await page.waitForTimeout(3600)
    await shot('result')
    expect(posted).toEqual([{ text: QUESTION, source: 'quiz' }])

    await page.getByRole('button', { name: '拿走我的卡' }).click()
    await expect(page.locator('main[data-route="cards"]')).toBeVisible()
    await page.waitForTimeout(3000)
    await shot('cards')

    const video = page.video()
    await page.close()
    await video?.saveAs(join(out, 'videos', 'quiz-walkthrough.webm'))
  })
})
