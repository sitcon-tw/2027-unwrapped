import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { GOLDEN, mockWorld } from './c1-mocks'

/*
 * C2a: prologue and act 1 stories 1.1–1.4 on /story, driven by the lab flags
 * (?fixture=, ?story=, ?freeze=, ?reduced=; lab builds only).
 *
 * The redirect check always runs. Everything else is evidence, off by
 * default (E2E_EVIDENCE=1), iPhone 15 only, written to <worktree>/evidence/C2a/:
 * - videos/<fixture>-<story>.webm  one real-time recording per story, full and sparse
 * - videos/full-act1-reduced.webm  the whole run under reduced motion
 * - frames/<fixture>-<story>-p<10|50|90>.png  stills at progress 0.1, 0.5, 0.9
 * - share/<fixture>-<story>-<size>.png  each shareFrame() through the lab template
 * - available.json  available() per story under all five fixtures
 */
const STORIES = [
  'prologue-computing',
  'first-answer',
  'year-in-answers',
  'universe-composition',
  'tech-age',
] as const
const ROLES = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse'] as const
const RECORDED = ['full', 'sparse'] as const
const FREEZE = [0.1, 0.5, 0.9] as const

const enabled = process.env.E2E_EVIDENCE === '1'
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C2a')

// Video only for evidence runs (a top-level option: it needs its own worker).
test.use({ video: enabled ? { mode: 'on', size: { width: 393, height: 852 } } : 'off' })

test('without a payload, /story goes back home', async ({ page }) => {
  await page.goto('/story')
  await expect(page).toHaveURL(/\/$/)
})

test('/story deep-links with ?fixture= into the player at P0', async ({ page }) => {
  await page.goto('/story?fixture=full')
  await expect(page.locator('[data-story-player]')).toHaveAttribute(
    'data-item',
    'prologue-computing',
  )
  // The app's one universe canvas, no second one.
  await expect(page.locator('canvas[data-universe]')).toHaveCount(1)
})

const PLACES = [
  'FAST_FOOD_3AM',
  'DORM_BUNK',
  'HACKATHON_FLOOR',
  'LAST_METRO',
  'CAFE',
  'LECTURE_BACKROW',
  'AIRPORT_GATE',
  'LIBRARY_WINDOW',
] as const

test('the eight place names never end on a one-character line at 375 px', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 375, height: 812 })
  const report: Record<string, number[]> = {}
  for (const place of PLACES) {
    await page.goto(`/story?fixture=full&story=coding-place&freeze=0.9&place=${place}`)
    await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 15_000 })
    // The place name: the first paragraph of Z3 (storyboard 1.8).
    const [lines] = await page.evaluate(() =>
      window.__storyLab!.lines('[data-zone="z3"] p:first-of-type'),
    )
    report[place] = lines ?? []
    expect(lines?.length ?? 0, place).toBeGreaterThan(0)
    expect(lines!.at(-1), `${place}: ${JSON.stringify(lines)}`).toBeGreaterThan(1)
  }
  // Through Headline, one size larger (text-5xl): balanced, stepped down if needed.
  await page.goto('/story?fixture=full&headlines=1')
  await expect(page.locator('[data-headline]')).toHaveCount(8)
  await page.waitForTimeout(300)
  const gallery = await page.evaluate(() => window.__storyLab!.lines('[data-headline]'))
  gallery.forEach((lines, i) => {
    report[`headline-${PLACES[i]}`] = lines
    expect(lines.at(-1), `${PLACES[i]}: ${JSON.stringify(lines)}`).toBeGreaterThan(2)
  })
  if (enabled) {
    mkdirSync(join(out, 'layout'), { recursive: true })
    writeFileSync(
      join(out, 'layout', 'place-lines-375.json'),
      `${JSON.stringify(report, null, 2)}\n`,
    )
    await page.screenshot({ path: join(out, 'layout', 'headlines-375.png') })
  }
})

/** F5 → P0 on the app's one canvas: same node before and after (a remount would cut). */
async function handOff(page: Page) {
  await mockWorld(page)
  await page.goto('/start?step=paste')
  await page.getByRole('textbox', { name: flowCopy.pasteTitle.text }).fill(GOLDEN.full)
  await expect(page.getByRole('heading', { name: flowCopy.dataTitle.text })).toBeVisible()
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    ;(window as unknown as { __f5Canvas?: Element | null }).__f5Canvas =
      document.querySelector('canvas[data-universe]')
  })
  await page.getByRole('button', { name: flowCopy.dataStart.text }).click()
}

async function sameCanvas(page: Page) {
  return page.evaluate(() => {
    const all = document.querySelectorAll('canvas[data-universe]')
    const before = (window as unknown as { __f5Canvas?: Element | null }).__f5Canvas
    return all.length === 1 && before !== null && all[0] === before
  })
}

test('F5 → P0 keeps the one universe canvas (no remount, no cut)', async ({ page }) => {
  await handOff(page)
  await expect(page).toHaveURL(/\/story$/, { timeout: 5000 })
  await expect(page.locator('[data-story-player]')).toHaveAttribute(
    'data-item',
    'prologue-computing',
  )
  expect(await sameCanvas(page)).toBe(true)
})

async function availability(page: Page, role: string): Promise<Record<string, boolean>> {
  await page.goto(`/story?fixture=${role}&story=none`)
  await page.waitForFunction(() => window.__storyLab !== undefined)
  return page.evaluate(() => window.__storyLab!.available)
}

test.describe('C2a evidence', () => {
  test.skip(!enabled, 'set E2E_EVIDENCE=1 to record evidence')
  // eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures pattern
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'iPhone 15', 'evidence is recorded on iPhone 15')
  })

  test('available() under all five fixtures', async ({ page }) => {
    mkdirSync(out, { recursive: true })
    const table: Record<string, Record<string, boolean>> = {}
    for (const role of ROLES) {
      const all = await availability(page, role)
      table[role] = Object.fromEntries(STORIES.map((id) => [id, all[id] ?? false]))
    }
    writeFileSync(join(out, 'available.json'), `${JSON.stringify(table, null, 2)}\n`)
    expect(table.full).toEqual(Object.fromEntries(STORIES.map((id) => [id, true])))
    expect(Object.values(table['quiz-only']!).some(Boolean)).toBe(false)
    expect(table.sparse!['tech-age']).toBe(false)
  })

  for (const role of RECORDED) {
    test(`stills at 0.1 / 0.5 / 0.9 and share frames (${role})`, async ({ page }) => {
      test.setTimeout(120_000)
      mkdirSync(join(out, 'frames'), { recursive: true })
      mkdirSync(join(out, 'share'), { recursive: true })
      const available = await availability(page, role)
      for (const id of STORIES) {
        if (!available[id]) continue
        for (const p of FREEZE) {
          await page.goto(`/story?fixture=${role}&story=${id}&freeze=${p}`)
          await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 10_000 })
          await page.screenshot({
            path: join(out, 'frames', `${role}-${id}-p${Math.round(p * 100)}.png`),
          })
        }
        for (const size of ['9x16', '4x5'] as const) {
          const url = await page.evaluate(([story, s]) => window.__storyLab!.sharePng(story, s), [
            id,
            size,
          ] as const)
          writeFileSync(
            join(out, 'share', `${role}-${id}-${size}.png`),
            Buffer.from(url.replace(/^data:image\/png;base64,/, ''), 'base64'),
          )
        }
      }
    })
  }

  test('1.2 unit never collides with the number; 1.3 draws and labels 8 planets', async ({
    page,
  }) => {
    test.setTimeout(240_000)
    mkdirSync(join(out, 'layout'), { recursive: true })
    for (const [width, height] of [
      [375, 812],
      [430, 932],
    ] as const) {
      await page.setViewportSize({ width, height })
      for (const commits of [7, 1337, 123456]) {
        await page.goto(`/story?fixture=full&story=year-in-answers&freeze=0.9&commits=${commits}`)
        await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 15_000 })
        const number = await page.locator('[data-year-hero] > span').nth(0).boundingBox()
        const unit = await page.locator('[data-year-hero] > span').nth(1).boundingBox()
        if (!number || !unit) throw new Error('hero not found')
        const overlap =
          number.x < unit.x + unit.width &&
          unit.x < number.x + number.width &&
          number.y < unit.y + unit.height &&
          unit.y < number.y + number.height
        expect(overlap, `${commits} commits at ${width}px`).toBe(false)
        expect(number.x + number.width).toBeLessThanOrEqual(width)
        expect(unit.x + unit.width).toBeLessThanOrEqual(width)
        await page.screenshot({ path: join(out, 'layout', `year-${commits}-${width}.png`) })
      }
      await page.goto('/story?fixture=full&story=universe-composition&freeze=0.9&languages=8')
      await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 15_000 })
      const labels = page.locator('[data-planet-label]')
      await expect(labels).toHaveCount(8)
      for (const box of await labels.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
      )) {
        expect(box.left).toBeGreaterThanOrEqual(0)
        expect(box.right).toBeLessThanOrEqual(width)
      }
      await page.screenshot({ path: join(out, 'layout', `universe-8-${width}.png`) })
    }
  })

  test.describe('recordings', () => {
    test('records the F5 → P0 hand-off (frame content sampled across it)', async ({ page }) => {
      test.setTimeout(120_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await handOff(page)
      // JPEG size of a frame every ~100ms through the morph and into P0, as a
      // proxy for how much is on screen: a cut to the bare navy ground would
      // show as a frame that compresses to a fraction of its neighbours.
      const samples: number[] = []
      for (let i = 0; i < 40; i++) {
        const shot = await page.screenshot({ scale: 'css', type: 'jpeg', quality: 40 })
        samples.push(shot.length)
        await page.waitForTimeout(100)
      }
      await expect(page.locator('[data-story-player]')).toHaveAttribute(
        'data-item',
        'prologue-computing',
      )
      expect(await sameCanvas(page)).toBe(true)
      writeFileSync(join(out, 'handoff-frame-bytes.json'), `${JSON.stringify(samples)}\n`)
      await page.waitForTimeout(3000)
      const video = page.video()
      await page.close()
      await video?.saveAs(join(out, 'videos', 'handoff-f5-p0.webm'))
    })

    for (const role of RECORDED) {
      for (const id of STORIES) {
        test(`plays ${id} (${role})`, async ({ page }) => {
          // Headless GL is slow; the player caps a frame at 100ms, so story
          // time can run slower than the wall clock here.
          test.setTimeout(120_000)
          mkdirSync(join(out, 'videos'), { recursive: true })
          const available = await availability(page, role)
          test.skip(!available[id], `${id} is skipped under ${role}`)
          await page.goto(`/story?fixture=${role}&story=${id}`)
          await expect(page.locator('[data-story-player]')).toBeVisible()
          await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
          const video = page.video()
          await page.close()
          await video?.saveAs(join(out, 'videos', `${role}-${id}.webm`))
        })
      }
    }

    test('plays the prologue and act 1 (1–4) under reduced motion', async ({ page }) => {
      test.setTimeout(240_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await page.goto('/story?fixture=full&reduced=1')
      await expect(page.locator('[data-story-player]')).toHaveAttribute(
        'data-item',
        'prologue-computing',
      )
      // The prologue, the EXPLORE card and the four stories, then the end.
      await expect(page.locator('[data-story-player]')).toHaveAttribute('data-item', 'act-1', {
        timeout: 30_000,
      })
      await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 200_000 })
      const video = page.video()
      await page.close()
      await video?.saveAs(join(out, 'videos', 'full-act1-reduced.webm'))
    })
  })
})
