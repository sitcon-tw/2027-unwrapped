import { act3Copy } from '@unwrapped/content/copy/act3'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { expect, type Locator, type Page, test } from '@playwright/test'

/*
 * Layouts that broke on real phones (review of 2026-12-25, an iPhone 15):
 * - 3.3: the lines under the ticked wall box ran into the date below them; iOS zoomed the page
 *   into the question field, whose text was under 16 px;
 * - 2.8, M9, 3.4 (2026-12-31): kinetic lines did not wrap, so the verdicts ran over each other
 *   and the closing lines left the screen;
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

  for (const [name, query] of [
    ['2.8 verdicts', 'fixture=full&story=agent-verdict&freeze=0.9'],
    ['M9 verdicts', 'fixture=web-memory&story=memory-verdict&freeze=0.9'],
    ['3.3 title', 'fixture=full&story=bring-your-question&freeze=0.9'],
    ['3.4 closing lines', 'fixture=full&story=credits&freeze=0.9'],
  ] as const) {
    test(`${name}: kinetic text wraps between word groups inside its box at ${at}`, async ({
      page,
    }) => {
      // The longest of the closing lines, which are picked at random.
      await page.addInitScript(() => {
        Math.random = () => 0.99
      })
      await page.setViewportSize(size)
      await page.goto(`/story?${query}`)
      await expect(page.locator('main[data-ready]')).toBeAttached()
      await page.evaluate(() => document.fonts.ready)
      const lines = await page.evaluate(() =>
        [
          ...new Set(
            [...document.querySelectorAll('[data-kinetic-group]')].map((g) => g.parentElement!),
          ),
        ].map((line) => {
          const host = line.closest('button, p, h1, h2')!.getBoundingClientRect()
          const units = [...line.querySelectorAll('[data-kinetic-group] > *')].map((u) =>
            u.getBoundingClientRect(),
          )
          return {
            text: line.textContent,
            left: Math.min(...units.map((u) => u.left)) - host.left,
            right: host.right - Math.max(...units.map((u) => u.right)),
            // An explicit break between every two groups, whatever this engine does without one.
            breaks: line.querySelectorAll(':scope > wbr').length,
            groups: line.querySelectorAll(':scope > [data-kinetic-group]').length,
          }
        }),
      )
      expect(lines.length).toBeGreaterThan(0)
      for (const l of lines) {
        expect(l.left, l.text).toBeGreaterThanOrEqual(-1)
        expect(l.right, l.text).toBeGreaterThanOrEqual(-1)
        expect(l.breaks, l.text).toBe(l.groups - 1)
      }
    })
  }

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
