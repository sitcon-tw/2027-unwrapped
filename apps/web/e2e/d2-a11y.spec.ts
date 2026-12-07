import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Locator, type Page, test } from '@playwright/test'
import { flowCopy as c } from '@unwrapped/content/copy/flow'

import { GOLDEN, mockBackend } from './helpers/d2-backend'
import { evidenceDir, player, seriousAxe, slug, startStories } from './helpers/d2-flow'

/*
 * D2 accessibility:
 * - axe on every route (and every F-step and the player), no serious or critical violations;
 * - the whole flow with the keyboard only, home to a downloaded card;
 * - the screen-reader announcements (aria-live) of the paste step and the stories.
 * Report: <worktree>/evidence/D2/a11y/<project>-axe.json.
 */

/** Settle enter animations before measuring contrast: wait until nothing moves for 2 frames. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let still = 0
        const tick = () => {
          const running = document
            .getAnimations()
            .filter(
              (a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity,
            )
          still = running.length === 0 ? still + 1 : 0
          if (still >= 2) resolve()
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
        setTimeout(resolve, 3000)
      }),
  )
}

const ROUTES: { name: string; open: (page: Page) => Promise<void> }[] = [
  { name: 'home', open: (p) => p.goto('/').then(() => undefined) },
  {
    name: 'start-github',
    open: async (p) => {
      await p.goto('/start?step=github')
      await p.locator('[data-github-login]').fill('octo-cat')
      await expect(p.locator('[data-confirm-card]')).toBeVisible()
    },
  },
  {
    name: 'start-prompt-options',
    open: async (p) => {
      await p.goto('/start?step=prompt')
      await p.getByRole('button', { name: c.optionsToggle.text }).click()
      await expect(p.locator('[data-module="shell"]')).toBeVisible()
    },
  },
  { name: 'start-paste', open: (p) => p.goto('/start?step=paste').then(() => undefined) },
  {
    name: 'start-data',
    open: async (p) => {
      await p.goto('/start?step=paste')
      await p.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
      await expect(p.locator('[data-step="data"]')).toBeVisible()
    },
  },
  {
    name: 'auth-failed',
    open: async (p) => {
      await p.goto('/auth/github?code=x&state=forged')
      await expect(p.getByRole('status')).toHaveText(c.authFailed.text)
    },
  },
  { name: 'settings', open: (p) => p.goto('/settings').then(() => undefined) },
  {
    name: 'story',
    open: async (p) => {
      await p.goto('/start?step=paste')
      await p.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
      await startStories(p)
      // Step until a story (not an act card) is on screen. Each press waits for the item it
      // left, so the player's own auto-advance cannot race it.
      for (let i = 0; i < 4; i++) {
        const item = (await player(p).getAttribute('data-item')) ?? ''
        if (!/^act-/.test(item) && (await player(p).getAttribute('data-index')) !== '0') break
        await p.keyboard.press('ArrowRight')
        await expect(player(p)).not.toHaveAttribute('data-item', item)
      }
      await expect(player(p)).not.toHaveAttribute('data-item', /^act-/)
    },
  },
  {
    name: 'cards',
    open: async (p) => {
      await p.goto('/cards?fixture=full')
      await expect(p.getByTestId('card-C')).toHaveAttribute('data-ready', 'true', {
        timeout: 60_000,
      })
    },
  },
  { name: 'me', open: (p) => p.goto('/me').then(() => undefined) },
  { name: 'wall', open: (p) => p.goto('/wall').then(() => undefined) },
  { name: 'admin', open: (p) => p.goto('/admin/questions').then(() => undefined) },
  {
    // The privacy statement is a sheet on home (a dialog on desktop), not a route.
    name: 'privacy',
    open: async (p) => {
      await p.goto('/')
      await p.getByRole('button', { name: c.homePrivacy.text }).click()
      await expect(p.locator('[data-sheet="privacy"]')).toBeVisible()
    },
  },
]

test('axe: no serious or critical violations on any route', async ({ page }, info) => {
  test.setTimeout(300_000)
  await mockBackend(page)
  const report: Record<string, string[]> = {}
  for (const route of ROUTES) {
    await test.step(route.name, async () => {
      await route.open(page)
      await settle(page)
      report[route.name] = await seriousAxe(page)
    })
  }
  writeFileSync(
    join(evidenceDir('a11y'), `${slug(info.project.name)}-axe.json`),
    JSON.stringify(report, null, 2),
  )
  const bad = Object.entries(report).filter(([, v]) => v.length > 0)
  expect(bad, JSON.stringify(bad, null, 2)).toEqual([])
})

/** Press Tab until `target` has focus (at most `max` presses), then return. */
async function tabTo(page: Page, target: Locator, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}

test('keyboard only: home to a downloaded card', async ({ page, browserName }) => {
  test.setTimeout(240_000)
  // WebKit only moves Tab focus to links and buttons with the macOS "all controls" setting,
  // which Playwright's WebKit does not set on Linux; Chromium runs the full walk.
  test.skip(browserName === 'webkit', 'Tab order is checked on Chromium (Pixel 7)')
  await mockBackend(page)
  await page.goto('/')
  await tabTo(page, page.getByRole('button', { name: c.homeStart.text }))
  await page.keyboard.press('Enter')
  // F2 範圍: GitHub and the coding agent, ticked with Space.
  await expect(page.locator('[data-step="scope"]')).toBeVisible()
  for (const scope of ['github', 'local']) {
    const card = page.locator(`[data-scope="${scope}"]`)
    await tabTo(page, card)
    await page.keyboard.press('Space')
    await expect(card).toHaveAttribute('aria-checked', 'true')
  }
  await tabTo(page, page.locator('[data-scope-start]'))
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-step="github"]')).toBeVisible()
  // F2: type the username; the lookup confirms it with the card.
  await tabTo(page, page.locator('[data-github-login]'))
  await page.keyboard.type('octo-cat')
  await expect(page.locator('[data-confirm-card]')).toBeVisible()
  await tabTo(page, page.getByRole('button', { name: c.next.text, exact: true }))
  await page.keyboard.press('Enter')
  // Public commits only: the trade-off sheet, confirmed from the keyboard.
  await tabTo(page, page.locator('[data-tradeoff="github-public"] [data-tradeoff-confirm]'))
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-step="prompt"]')).toBeVisible({ timeout: 15_000 })
  // F3: the options open from the keyboard, and a module switch toggles with Space.
  const toggle = page.getByRole('button', { name: c.optionsToggle.text })
  await tabTo(page, toggle)
  await page.keyboard.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const shell = page.locator('[data-module="shell"]')
  await tabTo(page, shell)
  const before = await shell.getAttribute('aria-checked')
  await page.keyboard.press('Space')
  await expect(shell).not.toHaveAttribute('aria-checked', before ?? '')
  await tabTo(page, page.getByRole('button', { name: c.promptDone.text }))
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-step="paste"]')).toBeVisible()
  await tabTo(page, page.getByRole('textbox', { name: c.pasteTitle.text }))
  await page.keyboard.insertText(GOLDEN.full)
  await expect(page.locator('[data-step="data"]')).toBeVisible()
  await tabTo(page, page.getByRole('button', { name: c.dataStart.text }))
  await page.keyboard.press('Enter')
  await expect(player(page)).toBeVisible()
  // Through every story with the arrow key, to the cards page.
  for (let i = 0; i < 60 && !/\/cards/.test(page.url()); i++) {
    const item = await player(page)
      .getAttribute('data-item')
      .catch(() => null)
    if (item === null) break
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(async () =>
        /\/cards/.test(page.url()) ? '<cards>' : await player(page).getAttribute('data-item'),
      )
      .not.toBe(item)
  }
  await expect(page.locator('main[data-route="cards"]')).toBeVisible()
  await expect(page.getByTestId('card-C')).toHaveAttribute('data-ready', 'true', {
    timeout: 60_000,
  })
  await tabTo(page, page.getByTestId('download'))
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Enter'),
  ])
  expect(download.suggestedFilename()).toMatch(/\.png$/)
})

test('screen reader: paste status and story announcements are live', async ({ page }) => {
  test.setTimeout(120_000)
  await mockBackend(page)
  await page.goto('/start?step=paste')
  const status = page.locator('[data-paste-status]')
  await expect(status).toHaveAttribute('aria-live', 'polite')
  await page.getByRole('textbox', { name: c.pasteTitle.text }).fill('just some chat text')
  await expect(status).toHaveText(c.errNotFound.text)

  await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
  await startStories(page)
  const announcer = page.locator('[data-announcer]')
  await expect(announcer).toHaveAttribute('aria-live', 'polite')
  const said: string[] = []
  for (let i = 0; i < 6; i++) {
    await expect(announcer).not.toHaveText('')
    said.push((await announcer.textContent())!.trim())
    const item = await player(page).getAttribute('data-item')
    await page.keyboard.press('ArrowRight')
    await expect(player(page)).not.toHaveAttribute('data-item', item!)
  }
  // Every page says something, and consecutive pages do not repeat each other.
  expect(said.every((s) => s.length > 0)).toBe(true)
  for (let i = 1; i < said.length; i++) expect(said[i]).not.toBe(said[i - 1])
  writeFileSync(join(evidenceDir('a11y'), 'announcements.json'), JSON.stringify(said, null, 2))
})
