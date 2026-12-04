import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

/*
 * Evidence runs for B2, off by default: E2E_EVIDENCE=1 to record.
 * - A real-time mobile recording of /lab/stories from the act-1 card through
 *   the act change to the end of the interactive story.
 * - A Chromium performance trace of rapid page turns, summarised as the
 *   longest main-thread tasks (budget: none over 50ms).
 * Output goes to <worktree>/evidence/B2/ (gitignored).
 */
const enabled = process.env.E2E_EVIDENCE === '1'
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'B2')

test.skip(!enabled, 'set E2E_EVIDENCE=1 to record evidence')
test.use({ video: { mode: 'on', size: { width: 390, height: 844 } } })

const player = (page: Page) => page.locator('[data-story-player]')
const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '-')

test('records a full play-through with an act change', async ({ page }, info) => {
  test.setTimeout(90_000)
  mkdirSync(out, { recursive: true })
  await page.goto('/lab/stories?open=1')
  await expect(player(page)).toHaveAttribute('data-item', 'act-1')
  await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers', { timeout: 5000 })
  await expect(player(page)).toHaveAttribute('data-item', 'universe-composition', {
    timeout: 10_000,
  })
  await expect(player(page)).toHaveAttribute('data-item', 'act-2', { timeout: 10_000 })
  await expect(player(page)).toHaveAttribute('data-item', 'anger-reasons', { timeout: 5000 })
  await page.waitForTimeout(2500)
  await page.getByRole('radio', { name: 'Still broken' }).click()
  await expect(player(page)).toHaveCount(0, { timeout: 10_000 })
  const video = page.video()
  await page.close()
  await video?.saveAs(join(out, `playthrough-${slug(info.project.name)}.webm`))
})

interface TraceEvent {
  name: string
  ph: string
  dur?: number
  ts: number
  tid: number
  pid: number
  args?: { name?: string }
}

test('page turns stay free of long tasks', async ({ page, browser, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'performance tracing is Chromium only')
  test.setTimeout(60_000)
  mkdirSync(out, { recursive: true })
  await page.goto('/lab/stories?open=1')
  await expect(player(page)).toBeVisible()
  await page.waitForTimeout(500)
  const tracePath = join(out, `trace-${slug(info.project.name)}.json`)
  await browser.startTracing(page, {
    path: tracePath,
    categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing'],
  })
  const box = await player(page).boundingBox()
  if (!box) throw new Error('no player')
  // Forward through every page, back again, forward again: 12 turns.
  for (const x of [0.8, 0.8, 0.8, 0.8, 0.15, 0.15, 0.15, 0.8, 0.8, 0.8, 0.15, 0.8]) {
    await page.touchscreen.tap(box.width * x, box.height / 2)
    await page.waitForTimeout(450)
  }
  await browser.stopTracing()

  const { traceEvents } = JSON.parse(readFileSync(tracePath, 'utf8')) as {
    traceEvents: TraceEvent[]
  }
  const main = traceEvents.find(
    (e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain',
  )
  const tasks = traceEvents
    .filter(
      (e) =>
        e.ph === 'X' &&
        e.name === 'RunTask' &&
        (!main || (e.pid === main.pid && e.tid === main.tid)),
    )
    .map((e) => (e.dur ?? 0) / 1000)
    .sort((a, b) => b - a)
  const summary = {
    project: info.project.name,
    turns: 12,
    mainThreadTasks: tasks.length,
    longestMs: tasks.slice(0, 5).map((ms) => Number(ms.toFixed(2))),
    over50ms: tasks.filter((ms) => ms > 50).length,
  }
  writeFileSync(
    join(out, `trace-summary-${slug(info.project.name)}.json`),
    JSON.stringify(summary, null, 2),
  )
  expect(summary.over50ms).toBe(0)
})
