import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/*
 * StoryPlayer gestures, keys and history on /lab/stories (B2 DoD).
 * The page clock is installed before load, so story time (rAF) and the
 * long-press timers move only when a test calls clock.runFor(): nothing
 * advances behind a test's back. Playlist: act-1 card, year-in-answers,
 * universe-composition, act-2 card, anger-reasons (interactive).
 */

const player = (page: Page) => page.locator('[data-story-player]')
const item = (page: Page) => player(page).getAttribute('data-item')

async function open(page: Page, query = '') {
  await page.clock.install()
  await page.goto(`/lab/stories?open=1${query}`)
  await expect(player(page)).toBeVisible()
  await expect(player(page)).toHaveAttribute('data-item', 'act-1')
}

async function size(page: Page) {
  const box = await player(page).boundingBox()
  if (!box) throw new Error('player has no box')
  return box
}

/** Real mouse drag (pointerType mouse) in small steps, like a finger. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 8 })
  await page.mouse.up()
}

async function tap(page: Page, x: number, y: number) {
  await page.touchscreen.tap(x, y)
}

test.describe('StoryPlayer', () => {
  test('tap right goes forward, tap left goes back', async ({ page }) => {
    await open(page)
    const { width, height } = await size(page)
    await tap(page, width * 0.8, height / 2)
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')
    await tap(page, width * 0.8, height / 2)
    await expect(player(page)).toHaveAttribute('data-item', 'universe-composition')
    await tap(page, width * 0.15, height / 2)
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')
  })

  test('taps in the top and bottom 80px never navigate', async ({ page }) => {
    await open(page)
    const { width, height } = await size(page)
    await tap(page, width * 0.3, 70)
    await tap(page, width * 0.8, height - 40)
    await page.clock.runFor(100)
    expect(await item(page)).toBe('act-1')
  })

  test('long press pauses at 200ms and hides the chrome at 600ms', async ({ page }) => {
    await open(page)
    const { width, height } = await size(page)
    await page.mouse.move(width / 2, height / 2)
    await page.mouse.down()
    await page.clock.runFor(250)
    await expect(player(page)).toHaveAttribute('data-paused', 'true')
    await expect(player(page)).not.toHaveAttribute('data-ui-hidden')
    await page.clock.runFor(400)
    await expect(player(page)).toHaveAttribute('data-ui-hidden', 'true')
    // Held well past the act card's 1.6s: still on it.
    await page.clock.runFor(3000)
    expect(await item(page)).toBe('act-1')
    await page.mouse.up()
    await expect(player(page)).not.toHaveAttribute('data-paused')
    await expect(player(page)).not.toHaveAttribute('data-ui-hidden')
    expect(await item(page)).toBe('act-1')
  })

  test('swipe down past 120px closes and pops the history entry', async ({ page }) => {
    await open(page)
    const { width } = await size(page)
    await drag(page, [width / 2, 300], [width / 2, 520])
    await expect(player(page)).toHaveCount(0)
    await expect(page).toHaveURL(/\/lab\/stories/)
  })

  test('a short swipe down springs back', async ({ page }) => {
    await open(page)
    const { width } = await size(page)
    await page.mouse.move(width / 2, 300)
    await page.mouse.down()
    // A slow drag in real time (about 0.2px/ms): Playwright's own `steps` fire
    // back to back, which reads as a flick and would close the player.
    for (let y = 306; y <= 360; y += 6) {
      await page.mouse.move(width / 2, y)
      await page.waitForTimeout(30)
    }
    await page.clock.runFor(200)
    await page.mouse.up()
    await page.clock.runFor(500)
    await expect(player(page)).toBeVisible()
  })

  test('horizontal swipe switches acts; edge-started swipes are ignored', async ({ page }) => {
    await open(page)
    const { width, height } = await size(page)
    await drag(page, [width - 60, height / 2], [40, height / 2])
    await expect(player(page)).toHaveAttribute('data-item', 'act-2')
    // From within 20px of the left edge: belongs to the OS back gesture.
    await drag(page, [8, height / 2], [width - 40, height / 2])
    await page.clock.runFor(100)
    expect(await item(page)).toBe('act-2')
    // The same swipe from inside the screen goes back an act.
    await drag(page, [60, height / 2], [width - 40, height / 2])
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')
  })

  test('arrow keys navigate, space pauses, Esc closes', async ({ page }) => {
    await open(page)
    await page.keyboard.press('ArrowRight')
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')
    await page.keyboard.press('ArrowRight')
    await expect(player(page)).toHaveAttribute('data-item', 'universe-composition')
    await page.keyboard.press('ArrowLeft')
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')
    await page.keyboard.press('Space')
    await expect(player(page)).toHaveAttribute('data-paused', 'true')
    await page.clock.runFor(10_000)
    expect(await item(page)).toBe('year-in-answers')
    await page.keyboard.press('Space')
    await expect(player(page)).not.toHaveAttribute('data-paused')
    await page.keyboard.press('Escape')
    await expect(player(page)).toHaveCount(0)
  })

  test('history back closes the stories and stays on the page', async ({ page }) => {
    await page.goto('/lab/stories')
    await page.clock.install()
    await page.getByRole('button', { name: 'Play demo' }).click()
    await expect(player(page)).toBeVisible()
    await page.goBack()
    await expect(player(page)).toHaveCount(0)
    await expect(page).toHaveURL(/\/lab\/stories/)
    // Focus returns to the button that opened the player.
    await expect(page.getByRole('button', { name: 'Play demo' })).toBeFocused()
  })

  test('auto-advances on the JS clock and waits on the interactive card', async ({ page }) => {
    await open(page)
    await page.clock.runFor(1700)
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')
    await page.clock.runFor(7100)
    await expect(player(page)).toHaveAttribute('data-item', 'universe-composition')
    await page.clock.runFor(7100 + 1700)
    await expect(player(page)).toHaveAttribute('data-item', 'anger-reasons')
    await expect(player(page)).toHaveAttribute('data-waiting', 'true')
    // The bar holds still while the question is read, then breathes after 8s unanswered.
    await page.clock.runFor(5000)
    await expect(player(page)).not.toHaveAttribute('data-breathing')
    await page.clock.runFor(4000)
    await expect(player(page)).toHaveAttribute('data-breathing', 'true')
    await page.clock.runFor(11_000)
    expect(await item(page)).toBe('anger-reasons')
    await page.getByRole('radio', { name: 'I did not ask you to change that' }).click()
    await expect(player(page)).not.toHaveAttribute('data-waiting')
    await expect(player(page)).not.toHaveAttribute('data-breathing')
    await page.clock.runFor(4500)
    // Past the last story the lab closes the player.
    await expect(player(page)).toHaveCount(0)
  })

  test('reduced motion keeps the same timing', async ({ page }) => {
    await open(page, '&reduced=1')
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', '')
    await page.clock.runFor(1700)
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')
    await page.clock.runFor(6000)
    expect(await item(page)).toBe('year-in-answers')
  })

  test('a failing story is skipped', async ({ page }) => {
    await open(page, '&broken=1')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(player(page)).toHaveAttribute('data-item', 'universe-composition')
  })

  test('keyboard reaches the pause and close buttons', async ({ page }) => {
    await open(page)
    await page.keyboard.press('Tab')
    const pause = page.locator('[data-player-pause]')
    await expect(pause).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(player(page)).toHaveAttribute('data-paused', 'true')
    await page.keyboard.press('Tab')
    await expect(page.locator('[data-player-close]')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(player(page)).toHaveCount(0)
  })

  test('has no serious axe violations', async ({ page }) => {
    await open(page)
    await page.keyboard.press('ArrowRight')
    await page.clock.runFor(2000)
    const results = await new AxeBuilder({ page }).include('[data-story-player]').analyze()
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    )
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([])
  })
})
