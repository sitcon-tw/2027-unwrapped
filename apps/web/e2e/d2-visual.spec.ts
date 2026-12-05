import { expect, type Page, test } from '@playwright/test'

import type { CardTemplatesHandle } from '../src/routes/cards/lab/harness'
import { advance, freezeClock } from './helpers/clock'

/*
 * D2 visual regression, iPhone 15 (WebKit) only so the baselines stay one set:
 *
 * - every story held at progress 0.5 (`/story?fixture=&story=&freeze=0.5`, the lab harness),
 *   with the page clock installed and never run past settling, so the universe is the same
 *   frame every time;
 * - every share card exported as a PNG through the C6a templates, full fixture and the
 *   quiz edition, 9:16.
 *
 * Baselines live next to this file (d2-visual.spec.ts-snapshots/). After an intended visual
 * change: scripts/heavy.sh pnpm --filter web exec playwright test d2-visual --workers=1
 * --project="iPhone 15" --update-snapshots, and review the PNG diffs in the commit.
 */

declare global {
  interface Window {
    __cardTemplates?: CardTemplatesHandle
  }
}

test.skip(({ browserName }) => browserName !== 'webkit', 'one engine holds the baselines')

/** Which fixture (and lab flag) shows each story; the first role where it is available. */
const ROLES = ['full', 'no-agent', 'sparse'] as const

async function availability(page: Page, role: string): Promise<Record<string, boolean>> {
  await page.goto(`/story?fixture=${role}&story=none&twin=matched`)
  await page.waitForFunction(() => window.__storyLab !== undefined)
  return page.evaluate(() => window.__storyLab!.available)
}

test('every story at progress 0.5', async ({ page }) => {
  test.setTimeout(600_000)
  const plan: [string, string][] = []
  for (const role of ROLES) {
    const available = await availability(page, role)
    for (const [id, on] of Object.entries(available)) {
      if (on && !plan.some(([s]) => s === id)) plan.push([id, role])
    }
  }
  // 21 stories in the registry; each must have been shown by some fixture.
  expect(plan.length, JSON.stringify(plan)).toBeGreaterThanOrEqual(20)

  // One still clock for every shot: the universe draws the same frame each time.
  await freezeClock(page)
  for (const [id, role] of plan) {
    await test.step(`${id} (${role})`, async () => {
      await page.goto(`/story?fixture=${role}&story=${id}&freeze=0.5&twin=matched`)
      const main = page.locator('main[data-frozen]')
      // Story time is frozen; only the page clock settles fonts, prepare() and two frames.
      // count() first: getAttribute() would wait for the element, and on the frozen clock
      // nothing mounts until advance() runs.
      const ready = async () =>
        (await main.count()) > 0 && (await main.getAttribute('data-ready')) !== null
      for (let i = 0; i < 80 && !(await ready()); i++) {
        await advance(page, 100)
      }
      await expect(main).toHaveAttribute('data-ready', 'true')
      await page.evaluate(() => document.fonts.ready)
      await advance(page, 100)
      await expect(page).toHaveScreenshot(`story-${id}.png`, {
        animations: 'disabled',
        caret: 'hide',
        // The universe is WebGL on SwiftShader: allow a little noise in the star field.
        maxDiffPixelRatio: 0.01,
      })
    })
  }
})

test('every card exported as PNG', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto('/cards?fixture=full')
  await page.waitForFunction(() => window.__cardTemplates !== undefined)
  for (const role of ['full', 'quiz-only'] as const) {
    const ids = await page.evaluate((r) => window.__cardTemplates!.cards(r), role)
    expect(ids.length).toBeGreaterThanOrEqual(2)
    for (const id of ids) {
      const url = await page.evaluate(([r, i]) => window.__cardTemplates!.renderPng(r, i, '9x16'), [
        role,
        id,
      ] as const)
      const png = Buffer.from(url.replace(/^data:image\/png;base64,/, ''), 'base64')
      expect(png.readUInt32BE(16)).toBe(1080)
      expect(png.readUInt32BE(20)).toBe(1920)
      expect(png).toMatchSnapshot(`card-${role}-${id}-9x16.png`, { maxDiffPixelRatio: 0.002 })
    }
  }
})
