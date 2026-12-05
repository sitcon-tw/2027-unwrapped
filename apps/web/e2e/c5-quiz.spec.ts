import { mkdirSync, writeFileSync } from 'node:fs'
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

/** The title's rendered lines, from one Range per grapheme grouped by line top. */
function titleLines(page: Page): Promise<string[]> {
  return page.locator('[data-headline]').evaluate((el) => {
    const seg = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
    const lines: { top: number; text: string }[] = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const { segment, index } of seg.segment(node.textContent ?? '')) {
        const r = document.createRange()
        r.setStart(node, index)
        r.setEnd(node, index + segment.length)
        const rect = r.getBoundingClientRect()
        if (rect.width === 0 && rect.height === 0) continue
        const line = lines.find((l) => Math.abs(l.top - rect.top) < rect.height / 2)
        if (line) line.text += segment
        else lines.push({ top: rect.top, text: segment })
      }
    }
    return lines.sort((a, b) => a.top - b.top).map((l) => l.text.trim())
  })
}

/**
 * Worst contrast of each option label against the pixels actually behind it: the label text is
 * made transparent, its box is screenshotted, and every pixel is compared with the text colour
 * (WCAG relative luminance).
 */
async function optionContrast(page: Page): Promise<{ text: string; ratio: number }[]> {
  const labels = page.locator('[data-slot="radio-card"] .text-lg')
  const texts = await labels.allTextContents()
  const color = await labels.first().evaluate((el) => getComputedStyle(el).color)
  const boxes = await labels.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height }
    }),
  )
  await page.evaluate(() => {
    const style = document.createElement('style')
    style.dataset.c5Hide = ''
    style.textContent = '[data-slot="radio-card"] .text-lg { color: transparent !important; }'
    document.head.append(style)
  })
  // One viewport shot in CSS pixels; each label's box is sampled from it.
  const shot = (await page.screenshot({ scale: 'css', animations: 'disabled' })).toString('base64')
  await page.evaluate(() => document.querySelector('style[data-c5-hide]')?.remove())
  const ratios = await page.evaluate(
    async ({ shot, boxes, color }) => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      const lum = (r: number, g: number, b: number) => {
        const c = [r, g, b].map((v) => {
          const x = v / 255
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
      }
      canvas.width = canvas.height = 1
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [tr, tg, tb] = ctx.getImageData(0, 0, 1, 1).data
      const text = lum(tr!, tg!, tb!)
      const img = new Image()
      img.src = `data:image/png;base64,${shot}`
      await img.decode()
      canvas.width = img.width
      canvas.height = img.height
      ctx.drawImage(img, 0, 0)
      return boxes.map((b) => {
        const d = ctx.getImageData(
          Math.round(b.x),
          Math.round(b.y),
          Math.max(1, Math.round(b.w)),
          Math.max(1, Math.round(b.h)),
        ).data
        let worst = Infinity
        for (let i = 0; i < d.length; i += 4) {
          const bg = lum(d[i]!, d[i + 1]!, d[i + 2]!)
          worst = Math.min(worst, (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05))
        }
        return worst
      })
    },
    { shot, boxes, color },
  )
  return texts.map((text, i) => ({ text, ratio: ratios[i]! }))
}

test.describe('titles and contrast', () => {
  test('titles break only between phrases; option labels keep >= 4.5:1 on the pixels', async ({
    page,
  }, info) => {
    test.setTimeout(480_000)
    await mockWorld(page)
    await page.goto('/quiz')
    await page.getByRole('button', { name: '開始' }).click()
    const report: unknown[] = []
    for (let n = 1; n <= 13; n++) {
      await expect(step(page)).toHaveAttribute('data-step', `q${n}`, { timeout: 20_000 })
      // Let the page and its options finish entering.
      await page.waitForTimeout(1000)
      const lines = await titleLines(page)
      const options = n <= 12 ? await optionContrast(page) : []
      report.push({ question: n, lines, options })
      for (const line of lines) {
        expect(line, `q${n} ${JSON.stringify(lines)}`).not.toMatch(/[「（『]$/)
        expect(line, `q${n} ${JSON.stringify(lines)}`).not.toMatch(/^[」）』，。？：、…]/)
      }
      if (lines.length > 1)
        expect([...lines.at(-1)!].length, `q${n} orphan ${JSON.stringify(lines)}`).toBeGreaterThan(
          2,
        )
      for (const o of options) expect(o.ratio, `q${n} ${o.text}`).toBeGreaterThanOrEqual(4.5)
      if (n <= 12)
        await page
          .getByRole('radio')
          .nth(n % 4)
          .click()
    }
    mkdirSync(out, { recursive: true })
    const project = info.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    writeFileSync(join(out, `titles-contrast-${project}.json`), JSON.stringify(report, null, 2))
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
