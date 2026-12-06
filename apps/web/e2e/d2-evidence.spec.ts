import { renameSync } from 'node:fs'
import { join } from 'node:path'

import { devices, expect, test } from '@playwright/test'
import { flowCopy as c } from '@unwrapped/content/copy/flow'

import { advance, freezeClock } from './helpers/clock'
import { GOLDEN, mockBackend } from './helpers/d2-backend'
import { evidenceDir, player, stepIs } from './helpers/d2-flow'

/*
 * D2 evidence for the design QA list (docs/impl/design-qa.md), iPhone 15 only, with
 * E2E_EVIDENCE=1. Written to <worktree>/evidence/D2/design-qa/:
 * - 1.2, 1.3 and 1.7 frames at progress 0.1, 0.5 and 0.9 (full fixture), for the re-review
 *   after C1's merge and the 1.7 command-star check;
 * - the F5 -> P0 handoff, recorded, with a check that the universe is one canvas throughout.
 */

test.skip(process.env.E2E_EVIDENCE !== '1', 'set E2E_EVIDENCE=1')
test.skip(({ browserName }) => browserName !== 'webkit', 'iPhone 15 only')

test('1.2, 1.3 and 1.7 frames', async ({ page }) => {
  test.setTimeout(300_000)
  const dir = evidenceDir('design-qa', 'frames')
  await freezeClock(page)
  for (const id of ['year-in-answers', 'universe-composition', 'command-playlist']) {
    for (const at of [0.1, 0.5, 0.9]) {
      await page.goto(`/story?fixture=full&story=${id}&freeze=${at}`)
      const main = page.locator('main[data-frozen]')
      // count() first: getAttribute() would wait for the element, and on the frozen clock
      // nothing mounts until advance() runs.
      const ready = async () =>
        (await main.count()) > 0 && (await main.getAttribute('data-ready')) !== null
      for (let i = 0; i < 80 && !(await ready()); i++) {
        await advance(page, 100)
      }
      await expect(main).toHaveAttribute('data-ready', 'true')
      await advance(page, 100)
      await page.screenshot({ path: join(dir, `${id}-${at}.png`) })
    }
  }
})

test('F5 -> P0 handoff: one canvas, no hard cut', async ({ browser }) => {
  test.setTimeout(180_000)
  const dir = evidenceDir('design-qa', 'video')
  const context = await browser.newContext({
    ...devices['iPhone 15'],
    recordVideo: { dir, size: { width: 393, height: 852 } },
  })
  const page = await context.newPage()
  await mockBackend(page)
  await page.goto('/start?step=paste')
  await stepIs(page, 'paste')
  await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
  await stepIs(page, 'data')
  await page.waitForLoadState('networkidle')
  // Tag the universe canvas; after the handoff the same node must still be there.
  const canvases = await page.locator('canvas').count()
  expect(canvases).toBeGreaterThan(0)
  await page
    .locator('canvas')
    .first()
    .evaluate((el) => {
      ;(el as HTMLCanvasElement & { __d2?: boolean }).__d2 = true
    })
  await page.getByRole('button', { name: c.dataStart.text }).click()
  await expect(player(page)).toBeVisible()
  await expect(player(page)).toHaveAttribute('data-item', /.+/)
  // Two seconds of P0 for the recording.
  await page.waitForTimeout(2000)
  const same = await page
    .locator('canvas')
    .evaluateAll((els) => els.some((el) => (el as HTMLCanvasElement & { __d2?: boolean }).__d2))
  expect(same, 'the F5 universe canvas survives into the stories').toBe(true)
  expect(await page.locator('canvas').count()).toBe(canvases)
  const video = page.video()!
  await context.close()
  renameSync(await video.path(), join(dir, 'f5-to-p0-iphone-15.webm'))
})
