import { act3Copy } from '@unwrapped/content/copy/act3'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { expect, type Locator, type Page, test } from '@playwright/test'

/*
 * Layouts that broke on real phones (review of 2026-12-25, an iPhone 15):
 * - 3.3: the lines under the ticked wall box ran into the date below them; iOS zoomed the page
 *   into the question field, whose text was under 16 px;
 * - the memory pages: an AI's answer longer than the lab's grew up over the kicker.
 */
const SIZES = [
  { width: 393, height: 659 },
  { width: 320, height: 568 },
] as const

const freeze = async (page: Page, query: string) => {
  await page.goto(`/story?${query}&freeze=1`)
  await expect(page.locator('main[data-ready]')).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
}
const box = async (l: Locator) => (await l.boundingBox())!

for (const size of SIZES) {
  const at = `${size.width}x${size.height}`

  test(`3.3 the wall box, its note and the send button stay above the date at ${at}`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    await freeze(page, 'fixture=full&twin=not-joined&story=bring-your-question')
    const input = page.getByLabel(act3Copy.questionPlaceholder.text)
    expect(await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(16)
    await input.fill('為什麼大家都在用 AI？')
    await page.getByRole('checkbox').click()
    const send = page.getByRole('button', { name: optinCopy.wallSend.text })
    const note = page.getByText(optinCopy.wallReviewed.text)
    await expect(send).toBeVisible()
    const date = await box(page.locator('[data-zone="z3"]'))
    for (const el of [send, note]) {
      const b = await box(el)
      expect(b.y + b.height).toBeLessThanOrEqual(date.y + 1)
    }
    const wall = await box(page.getByRole('checkbox'))
    const field = await box(input)
    expect(wall.y).toBeGreaterThanOrEqual(field.y + field.height)
  })

  for (const story of ['portrait', 'topics', 'ritual', 'moments', 'blindspot', 'arc', 'unasked']) {
    test(`memory-${story}: the longest answer stays under the kicker at ${at}`, async ({
      page,
    }) => {
      await page.setViewportSize(size)
      await freeze(page, `fixture=web-memory&long=1&story=memory-${story}`)
      const kicker = await box(page.locator('[data-zone="z1"] h2'))
      const content = await box(page.locator('[data-fit-column]'))
      expect(content.y).toBeGreaterThanOrEqual(kicker.y + kicker.height - 1)
      expect(content.y + content.height).toBeLessThanOrEqual(size.height)
    })
  }
}
