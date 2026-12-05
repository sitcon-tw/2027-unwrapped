import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

/*
 * P2b story timing on the P1 API (V1 report rows 5, 6, 7; X-2, X-4, X-5, X-6, X-10, D-16),
 * driven by the /story lab flags (lab builds only, offline services unless ?twin=):
 * - 3.2: the lead-in line (answers) is readable for >= 2s before the listen line replaces it.
 * - 3.3 take-cards and skip, 2.6 decline: the next page is on within 500ms of the tap.
 * - 2.6: B (waiting) plays 5s, C (matched) 7s; only C shows the share button.
 * - D-16 / X-2 at 375px: KineticText never wraps inside a word group, never starts a line
 *   with closing punctuation; the 3.4 credits line keeps its words whole.
 * Evidence (always written; evidence/ is gitignored): <worktree>/evidence/P2b/
 *   stills/<story>-p50|p90.png, linebreak/*.png, timing.json, videos/3.2.webm, videos/3.3.webm
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'P2b')
const player = (page: Page) => page.locator('[data-story-player]')

// Recorded for every test (a new worker per option set is not allowed in a describe);
// only the two recordings below are saved.
test.use({ video: { mode: 'on', size: { width: 393, height: 852 } } })

test.beforeAll(() => mkdirSync(out, { recursive: true }))

/*
 * Story time, not wall time: the engine's clock adds each frame's delta capped at 100ms
 * (MAX_FRAME_MS), so on a loaded machine a 1.6s act card can take 5s of wall time. The page
 * keeps the same sum in `window.__storyMs`, and the timing checks read that.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __storyMs: number }
    w.__storyMs = 0
    let last: number | null = null
    const tick = (ts: number) => {
      if (last !== null) w.__storyMs += Math.min(Math.max(ts - last, 0), 100)
      last = ts
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
})
// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures pattern
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'iPhone 15', 'checked on iPhone 15')
})

const timings: Record<string, unknown> = {}
test.afterAll(() => {
  // Merge: a failed test restarts the worker, which starts a fresh `timings`.
  const path = join(out, 'timing.json')
  const before = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as object) : {}
  writeFileSync(path, `${JSON.stringify({ ...before, ...timings }, null, 2)}\n`)
})

async function open(page: Page, query: string, id: string) {
  await page.goto(`/story?${query}`)
  // The act card plays first.
  await expect(player(page)).toHaveAttribute('data-item', id, { timeout: 20_000 })
}

/**
 * Tap `selector` and return ms until the page moves on: the player's item changes, or (the
 * lab plays one story) the run ends. Both are recorded in the page by a MutationObserver.
 */
async function tapToAdvance(page: Page, selector: string): Promise<number> {
  return page.evaluate(
    (sel) =>
      new Promise<number>((resolve, reject) => {
        const el = document.querySelector('[data-story-player]')!
        const item = el.getAttribute('data-item')
        const moved = () =>
          !el.isConnected ||
          el.getAttribute('data-item') !== item ||
          document.querySelector('main[data-ended]') !== null
        const observer = new MutationObserver(() => {
          if (!moved()) return
          observer.disconnect()
          resolve(performance.now() - at)
        })
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-item', 'data-ended'],
        })
        setTimeout(() => reject(new Error('did not advance within 5s')), 5000)
        const at = performance.now()
        ;(document.querySelector(sel) as HTMLElement).click()
      }),
    selector,
  )
}

const button = (name: string) => `xpath=//button[normalize-space(.)="${name}"]`

test.describe('interaction to advance < 500ms', () => {
  test('3.3 take my cards (nothing to send)', async ({ page }) => {
    await open(page, 'fixture=full&story=bring-your-question', 'bring-your-question')
    await page.waitForTimeout(2200)
    const button = page.getByRole('button', { name: '拿走我的卡' })
    await expect(button).toBeEnabled()
    await button.evaluate((el) => el.setAttribute('data-p2b-tap', ''))
    const ms = await tapToAdvance(page, '[data-p2b-tap]')
    timings['3.3-take-cards-ms'] = Math.round(ms)
    expect(ms).toBeLessThan(500)
  })

  test('3.3 not now (skip)', async ({ page }) => {
    await open(page, 'fixture=full&story=bring-your-question', 'bring-your-question')
    await page.waitForTimeout(2200)
    await page.getByRole('button', { name: '先不寫' }).evaluate((el) => {
      el.setAttribute('data-p2b-tap', '')
    })
    const ms = await tapToAdvance(page, '[data-p2b-tap]')
    timings['3.3-skip-ms'] = Math.round(ms)
    expect(ms).toBeLessThan(500)
  })

  test('2.6 decline', async ({ page }) => {
    await open(page, 'fixture=full&story=universe-twin&twin=not-joined', 'universe-twin')
    await page.waitForTimeout(1500)
    const ms = await tapToAdvance(page, '[data-twin-decline]')
    timings['2.6-decline-ms'] = Math.round(ms)
    expect(ms).toBeLessThan(500)
  })
})

test('3.2 lead-in stays readable >= 2s', async ({ page }) => {
  await page.goto('/story?fixture=full&story=agent-verdict')
  // Sample the answers line's effective opacity on every frame until the cards are up.
  const samples = await page.evaluate(async () => {
    const player = () => document.querySelector('[data-story-player]')
    while (player()?.getAttribute('data-item') !== 'agent-verdict') {
      await new Promise((r) => requestAnimationFrame(r))
    }
    const opacityOf = (el: Element | null) => {
      let o = 1
      for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity)
      return o
    }
    const line = () =>
      [...document.querySelectorAll('[data-page="agent-verdict"] p')].find((p) =>
        p.textContent?.startsWith('答案，你今年拿了'),
      ) ?? null
    const clock = () => (window as unknown as { __storyMs: number }).__storyMs
    const out: { t: number; o: number }[] = []
    const start = clock()
    while (clock() - start < 4000) {
      out.push({ t: clock() - start, o: opacityOf(line()) })
      await new Promise((r) => requestAnimationFrame(r))
    }
    return out
  })
  const visible = samples.filter((s) => s.o >= 0.5)
  const span = visible.length ? visible.at(-1)!.t - visible[0]!.t : 0
  timings['3.2-lead-in-visible-ms'] = Math.round(span)
  expect(span).toBeGreaterThanOrEqual(2000)
})

test.describe('2.6 B 5s, C 7s; share only in C', () => {
  for (const [state, ms] of [
    ['waiting', 5000],
    ['matched', 7000],
  ] as const) {
    test(state, async ({ page }) => {
      test.setTimeout(60_000)
      await page.goto(`/story?fixture=full&story=universe-twin&twin=${state}`)
      // Story time from the page coming on to the end of the run, and whether the share
      // button ever showed, checked on every frame.
      const { played, shareSeen } = await page.evaluate(async () => {
        const clock = () => (window as unknown as { __storyMs: number }).__storyMs
        const frame = () => new Promise((r) => requestAnimationFrame(r))
        const item = () =>
          document.querySelector('[data-story-player]')?.getAttribute('data-item') ?? null
        while (item() !== 'universe-twin') await frame()
        const start = clock()
        let seen = false
        while (!document.querySelector('main[data-ended]') && clock() - start < 15_000) {
          if (document.querySelector('[data-player-share]')) seen = true
          await frame()
        }
        return { played: clock() - start, shareSeen: seen }
      })
      timings[`2.6-${state}-share-button`] = shareSeen
      timings[`2.6-${state}-played-ms`] = Math.round(played)
      expect(played).toBeGreaterThan(ms - 300)
      // The page transition out adds `duration.scene` before the run ends.
      expect(played).toBeLessThan(ms + 1200)
      expect(shareSeen).toBe(state === 'matched')
    })
  }
})

/** Lines of every grapheme KineticText on the page, and any word group that wrapped inside. */
async function lineBreaks(page: Page) {
  return page.evaluate(() => {
    const report: { text: string; lines: string[]; splitGroups: string[] }[] = []
    for (const kin of document.querySelectorAll('[aria-hidden="true"]')) {
      // Only this KineticText's own groups (line spans, then groups), not nested ones.
      const groups = [...kin.querySelectorAll(':scope > span > [data-kinetic-group]')]
      if (groups.length === 0) continue
      const units = groups.flatMap((g) => [...g.children] as HTMLElement[])
      const lines = new Map<number, string>()
      for (const u of units) {
        const top = Math.round(u.getBoundingClientRect().top)
        const key = [...lines.keys()].find((k) => Math.abs(k - top) < 6) ?? top
        lines.set(key, (lines.get(key) ?? '') + u.textContent)
      }
      const splitGroups = groups
        .filter((g) => {
          const tops = [...g.children].map((c) => Math.round(c.getBoundingClientRect().top))
          return Math.max(...tops) - Math.min(...tops) > 6
        })
        .map((g) => g.textContent ?? '')
      report.push({
        text: units.map((u) => u.textContent).join(''),
        lines: [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t),
        splitGroups,
      })
    }
    return report
  })
}

test.describe('D-16 / X-2 line breaking at 375px', () => {
  test.use({ viewport: { width: 375, height: 812 } })
  for (const [name, id, at] of [
    ['3.2', 'agent-verdict', 0.5],
    ['3.3', 'bring-your-question', 0.5],
    ['3.4', 'credits', 0.9],
  ] as const) {
    test(`${name} ${id}`, async ({ page }) => {
      mkdirSync(join(out, 'linebreak'), { recursive: true })
      await page.goto(`/story?fixture=full&story=${id}&freeze=${at}`)
      await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 10_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(400)
      await page.screenshot({ path: join(out, 'linebreak', `${name}-375.png`) })
      const report = await lineBreaks(page)
      timings[`linebreak-${name}`] = report
      expect(report.length).toBeGreaterThan(0)
      for (const k of report) {
        expect(k.splitGroups, k.text).toEqual([])
        for (const line of k.lines.slice(1)) {
          expect(line, k.text).not.toMatch(/^[、。，．：；！？）」』】…,.:;!?)\]]/u)
        }
        for (const line of k.lines.slice(0, -1)) {
          expect(line, k.text).not.toMatch(/[（「『【([]$/u)
        }
      }
      if (id === 'credits') {
        // X-2: every line ends at a word boundary.
        const credits = report.find((k) => k.text.startsWith('So long'))!
        for (const line of credits.lines.slice(0, -1)) expect(line).toMatch(/[\s,.]$/u)
      }
    })
  }
})

test.describe('stills at p50 and p90', () => {
  for (const [id, query] of [
    ['command-playlist', ''],
    ['agent-verdict', ''],
    ['bring-your-question', ''],
    ['credits', ''],
    ['universe-twin', '&twin=not-joined'],
    ['universe-twin', '&twin=waiting'],
    ['universe-twin', '&twin=matched'],
  ] as const) {
    test(`${id}${query}`, async ({ page }) => {
      mkdirSync(join(out, 'stills'), { recursive: true })
      const suffix = query ? `-${query.split('=')[1]}` : ''
      for (const at of [0.5, 0.9]) {
        await page.goto(`/story?fixture=full&story=${id}&freeze=${at}${query}`)
        await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 10_000 })
        await page.waitForTimeout(400)
        await page.screenshot({
          path: join(out, 'stills', `${id}${suffix}-p${Math.round(at * 100)}.png`),
        })
      }
    })
  }
})

test.describe('recordings', () => {
  test('3.2: lead-in, pick, reveal', async ({ page }) => {
    test.setTimeout(60_000)
    await open(page, 'fixture=full&story=agent-verdict', 'agent-verdict')
    await page.waitForTimeout(5200)
    await page.getByRole('radio').nth(1).click()
    await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 20_000 })
    const video = page.video()
    await page.close()
    mkdirSync(join(out, 'videos'), { recursive: true })
    await video?.saveAs(join(out, 'videos', '3.2.webm'))
  })

  test('3.3: type, take the cards, straight on', async ({ page }) => {
    test.setTimeout(60_000)
    await open(page, 'fixture=full&story=bring-your-question', 'bring-your-question')
    await page.waitForTimeout(2200)
    const input = page.getByLabel('你最想問的問題')
    await input.fill('')
    await input.pressSequentially('為什麼答案越多，問題也越多？', { delay: 60 })
    await input.blur()
    await page.waitForTimeout(600)
    await page.locator(button('拿走我的卡')).click()
    // The lab plays this one story, so moving on ends the run.
    await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 2000 })
    await page.waitForTimeout(1500)
    const video = page.video()
    await page.close()
    mkdirSync(join(out, 'videos'), { recursive: true })
    await video?.saveAs(join(out, 'videos', '3.3.webm'))
  })
})
