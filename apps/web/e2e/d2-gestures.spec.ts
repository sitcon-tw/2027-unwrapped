import { expect, type Page, test } from '@playwright/test'
import { flowCopy as c } from '@unwrapped/content/copy/flow'

import { GOLDEN, mockBackend } from './helpers/d2-backend'
import { player, stepIs } from './helpers/d2-flow'
import { advance, installRunningClock } from './helpers/clock'
import { dragBy, pressAt, tapAt } from './helpers/gestures'
import { forceReducedMotion } from './helpers/reduced-motion'

/*
 * D2: gestures and timing on the real /story (store-fed, production build), not the lab.
 *
 * Independent of machine speed:
 * - The page clock runs in real time through the entry flow and is paused on F5, before the
 *   stories open. From then on story time moves only in `step` increments, and only until
 *   the state a test waits for appears, so an auto-advance can never sneak in.
 * - Taps and drags are sent as one page task (helpers/gestures.ts): a slow machine cannot
 *   stretch a tap past the 250 ms tap limit or give a drag a velocity.
 * - Every assertion reads the player's data attributes (data-item, data-paused, ...).
 */

const STEP_MS = 50

/** Open the stories from F5 on a paused clock; returns the first item's key. */
async function toStories(page: Page): Promise<string> {
  await mockBackend(page)
  const pause = await installRunningClock(page)
  await page.goto('/start?step=paste')
  await stepIs(page, 'paste')
  await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
  await stepIs(page, 'data')
  // Hold time still; the start button's exit and the player's mount run on the paused clock.
  await pause()
  await page.getByRole('button', { name: c.dataStart.text }).click()
  await until(page, async () => (await player(page).count()) > 0)
  await expect(player(page)).toHaveAttribute('data-item', /.+/)
  return (await item(page))!
}

/** Move story time in small steps until `check` holds (at most `maxMs` of story time). */
async function until(page: Page, check: () => Promise<boolean>, maxMs = 5000) {
  for (let t = 0; t <= maxMs; t += STEP_MS) {
    if (await check()) return
    await advance(page, STEP_MS)
  }
  expect(await check(), `not reached within ${maxMs} ms of story time`).toBe(true)
}

const item = (page: Page) => player(page).getAttribute('data-item')
const itemIs = (page: Page, key: string) => async () => (await item(page)) === key
const itemIsNot = (page: Page, key: string) => async () => (await item(page)) !== key
const attr = (page: Page, name: string) => async () =>
  (await player(page).getAttribute(name)) !== null

async function box(page: Page) {
  const b = await player(page).boundingBox()
  if (!b) throw new Error('player has no box')
  return b
}

test.describe('stories on /story', () => {
  test.setTimeout(120_000)

  test('tap right goes forward, tap left goes back', async ({ page }) => {
    const first = await toStories(page)
    const b = await box(page)
    await tapAt(player(page), b.width * 0.85, b.height / 2)
    await until(page, itemIsNot(page, first))
    const second = (await item(page))!
    await tapAt(player(page), b.width * 0.85, b.height / 2)
    await until(page, itemIsNot(page, second))
    await tapAt(player(page), b.width * 0.15, b.height / 2)
    await until(page, itemIs(page, second))
  })

  test('taps in the top and bottom 80px never navigate', async ({ page }) => {
    const first = await toStories(page)
    const b = await box(page)
    await tapAt(player(page), b.width * 0.85, 40)
    await tapAt(player(page), b.width * 0.85, b.height - 40)
    await advance(page, 300)
    expect(await item(page)).toBe(first)
  })

  test('long press pauses at 200 ms, hides the chrome at 600 ms, resumes on release', async ({
    page,
  }) => {
    const first = await toStories(page)
    const b = await box(page)
    const release = await pressAt(player(page), b.width / 2, b.height / 2)
    await advance(page, 250)
    await expect(player(page)).toHaveAttribute('data-paused', 'true')
    await expect(player(page)).not.toHaveAttribute('data-ui-hidden')
    await advance(page, 400)
    await expect(player(page)).toHaveAttribute('data-ui-hidden', 'true')
    // Held for 10 s of story time: still on the same page.
    await advance(page, 10_000)
    expect(await item(page)).toBe(first)
    await release()
    await expect(player(page)).not.toHaveAttribute('data-paused')
    await expect(player(page)).not.toHaveAttribute('data-ui-hidden')
    expect(await item(page)).toBe(first)
  })

  test('swipe down closes the stories and leaves /story', async ({ page }) => {
    await toStories(page)
    const b = await box(page)
    await dragBy(player(page), [b.width / 2, 300], [b.width / 2, 560])
    await until(page, async () => (await player(page).count()) === 0)
    await expect(page).not.toHaveURL(/\/story/)
  })

  test('a short drag down springs back', async ({ page }) => {
    const first = await toStories(page)
    const b = await box(page)
    await dragBy(player(page), [b.width / 2, 300], [b.width / 2, 360])
    await advance(page, 600)
    await expect(player(page)).toBeVisible()
    expect(await item(page)).toBe(first)
  })

  test('horizontal swipe jumps an act; an edge swipe is left to the OS', async ({ page }) => {
    const first = await toStories(page)
    const b = await box(page)
    const y = b.height / 2
    // From within 20px of the left edge: the OS back gesture, not ours.
    await dragBy(player(page), [8, y], [b.width - 40, y])
    await advance(page, 200)
    expect(await item(page)).toBe(first)
    // Next act: lands on an act card.
    await dragBy(player(page), [b.width - 60, y], [40, y])
    await until(page, itemIsNot(page, first))
    const act = (await item(page))!
    expect(act).toMatch(/^act-\d$/)
    await dragBy(player(page), [b.width - 60, y], [40, y])
    await until(page, itemIsNot(page, act))
    const next = (await item(page))!
    expect(next).toMatch(/^act-\d$/)
    expect(next > act).toBe(true)
    // Previous act: back into the act before (its card or its first story).
    await dragBy(player(page), [60, y], [b.width - 40, y])
    await until(page, itemIsNot(page, next))
    expect(await item(page)).not.toMatch(new RegExp(`^${next}$|^act-[${next.slice(4)}-9]$`))
  })

  test('history back closes the stories', async ({ page }) => {
    const first = await toStories(page)
    await page.keyboard.press('ArrowRight')
    await until(page, itemIsNot(page, first))
    await page.goBack()
    await until(page, async () => (await player(page).count()) === 0)
  })

  test('Esc closes, arrows navigate, Space pauses', async ({ page }) => {
    const first = await toStories(page)
    await page.keyboard.press('ArrowRight')
    await until(page, itemIsNot(page, first))
    const story = (await item(page))!
    await page.keyboard.press('ArrowLeft')
    await until(page, itemIs(page, first))
    await page.keyboard.press('ArrowRight')
    await until(page, itemIs(page, story))
    await page.keyboard.press('Space')
    await until(page, attr(page, 'data-paused'))
    await advance(page, 15_000)
    expect(await item(page)).toBe(story)
    await page.keyboard.press('Space')
    await expect(player(page)).not.toHaveAttribute('data-paused')
    await page.keyboard.press('Escape')
    await until(page, async () => (await player(page).count()) === 0)
    await expect(page).not.toHaveURL(/\/story/)
  })

  test('going to the background pauses; coming back resumes where it was', async ({ page }) => {
    const first = await toStories(page)
    await page.keyboard.press('ArrowRight')
    await until(page, itemIsNot(page, first))
    const story = (await item(page))!
    const setHidden = (hidden: boolean) =>
      page.evaluate((h) => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => (h ? 'hidden' : 'visible'),
        })
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
        document.dispatchEvent(new Event('visibilitychange'))
      }, hidden)
    await setHidden(true)
    await expect(player(page)).toHaveAttribute('data-paused', 'true')
    // A minute in the background: no story time passes.
    await advance(page, 60_000)
    expect(await item(page)).toBe(story)
    await setHidden(false)
    await expect(player(page)).not.toHaveAttribute('data-paused')
    expect(await item(page)).toBe(story)
    // The story clock runs again: the story hands over after its own length.
    await until(page, itemIsNot(page, story), 20_000)
  })

  test('auto-advance runs on story time only', async ({ page }) => {
    const first = await toStories(page)
    // Paused page clock: real seconds pass, story time does not.
    await page.waitForTimeout(2500)
    expect(await item(page)).toBe(first)
    // The first page hands over on story time alone.
    await until(page, itemIsNot(page, first), 20_000)
  })
})

test.describe('reduced motion', () => {
  test.beforeEach(async ({ page }) => forceReducedMotion(page))

  test('the stories keep the same timing under forced reduced motion', async ({ page }) => {
    test.setTimeout(120_000)
    const first = await toStories(page)
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', '')
    await until(page, itemIsNot(page, first), 20_000)
    await page.keyboard.press('ArrowLeft')
    await until(page, itemIs(page, first))
  })
})
