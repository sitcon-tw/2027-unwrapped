import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { labAvailability, saveSharePng } from './helpers/story-lab'

/*
 * C2b: act 1 stories 1.5–1.10 on /story, driven by the lab flags
 * (?fixture=, ?story=, ?freeze=, ?reduced=; lab builds only).
 *
 * Evidence only, off by default (E2E_EVIDENCE=1), iPhone 15 only, written to
 * <worktree>/evidence/C2b/:
 * - videos/<fixture>-<story>.webm  one real-time recording per story, full and sparse
 *   (1.7 answers with the right option once the options are in)
 * - videos/full-act1b-reduced.webm  1.5–1.10 under reduced motion
 * - frames/<fixture>-<story>-p<10|50|90>.png  stills at progress 0.1, 0.5, 0.9
 *   (1.7 is interactive: 0.5 is the waiting quiz, 0.9 the playlist)
 * - guess/<case>.png  1.7 unanswered (breathing), right guess, wrong guess
 * - share/<fixture>-<story>-<size>.png  each shareFrame() through the lab template
 * - available.json  available() per story under all five fixtures
 */
const STORIES = [
  'top-project',
  'answer-journeys',
  'command-playlist',
  'time-machine',
  'celebrity-match',
] as const
const ROLES = ['full', 'no-agent', 'no-github', 'github-only', 'sparse'] as const
const RECORDED = ['full', 'sparse'] as const
const FREEZE = [0.1, 0.5, 0.9] as const

const enabled = process.env.E2E_EVIDENCE === '1'
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C2b')

test.use({ video: enabled ? { mode: 'on', size: { width: 393, height: 852 } } : 'off' })

/** Wait until the player shows 1.7 and its four options are in. */
async function openQuiz(page: Page, role: string, reduced = false) {
  await page.goto(`/story?fixture=${role}&story=command-playlist${reduced ? '&reduced=1' : ''}`)
  const player = page.locator('[data-story-player]')
  await expect(player).toHaveAttribute('data-item', 'command-playlist', { timeout: 15_000 })
  await expect(page.getByRole('radio')).toHaveCount(4)
  // The options' enter (main phase, ~1s) settles.
  await page.waitForTimeout(2200)
  return player
}

test.describe('C2b evidence', () => {
  test.skip(!enabled, 'set E2E_EVIDENCE=1 to record evidence')
  // eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures pattern
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'iPhone 15', 'evidence is recorded on iPhone 15')
  })

  test('available() under all five fixtures', async ({ page }) => {
    mkdirSync(out, { recursive: true })
    const table: Record<string, Record<string, boolean>> = {}
    for (const role of ROLES) {
      const all = await labAvailability(page, role)
      table[role] = Object.fromEntries(STORIES.map((id) => [id, all[id] ?? false]))
    }
    writeFileSync(join(out, 'available.json'), `${JSON.stringify(table, null, 2)}\n`)
    expect(table.full).toEqual(Object.fromEntries(STORIES.map((id) => [id, true])))
    // GitHub only (the F3 skip): what the GitHub snapshot feeds, nothing else.
    const githubOnly = new Set([
      'prologue-computing',
      'month-guess',
      'year-in-answers',
      'open-source',
      'time-machine',
      'bring-your-question',
      'credits',
    ])
    expect(table['github-only']).toEqual(
      Object.fromEntries(STORIES.map((id) => [id, githubOnly.has(id)])),
    )
    expect(table.sparse!['answer-journeys']).toBe(true)
    expect(table.sparse!['top-project']).toBe(false)
  })

  for (const role of RECORDED) {
    test(`stills at 0.1 / 0.5 / 0.9 and share frames (${role})`, async ({ page }) => {
      test.setTimeout(180_000)
      mkdirSync(join(out, 'frames'), { recursive: true })
      mkdirSync(join(out, 'share'), { recursive: true })
      const available = await labAvailability(page, role)
      for (const id of STORIES) {
        if (!available[id]) continue
        for (const p of FREEZE) {
          await page.goto(`/story?fixture=${role}&story=${id}&freeze=${p}`)
          await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 10_000 })
          // Illustrations load lazily; give them a moment after prepare().
          await page.waitForTimeout(300)
          await page.screenshot({
            path: join(out, 'frames', `${role}-${id}-p${Math.round(p * 100)}.png`),
          })
        }
        for (const size of ['9x16', '4x5'] as const) {
          await saveSharePng(page, id, size, join(out, 'share', `${role}-${id}-${size}.png`))
        }
      }
    })
  }

  test('1.7 guess: unanswered, right, wrong', async ({ page }) => {
    test.setTimeout(120_000)
    mkdirSync(join(out, 'guess'), { recursive: true })

    // Unanswered: still waiting after 8s, the bar breathing, never advancing.
    let player = await openQuiz(page, 'full')
    // 8s on the player's JS clock, which runs slower than the wall clock headless.
    await expect(player).toHaveAttribute('data-breathing', { timeout: 30_000 })
    await expect(player).toHaveAttribute('data-item', 'command-playlist')
    await page.screenshot({ path: join(out, 'guess', 'unanswered-breathing.png') })

    // Right: the answer outlined, the others dimmed; then the playlist.
    player = await openQuiz(page, 'full')
    await page.getByRole('radio', { name: 'git' }).click()
    await expect(page.getByRole('radio', { name: 'git' })).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(out, 'guess', 'right-feedback.png') })
    await page.waitForTimeout(3000)
    await page.screenshot({ path: join(out, 'guess', 'right-playlist.png') })

    // Wrong: the pick stays visible at 40%, the answer outlined.
    player = await openQuiz(page, 'full')
    await page.getByRole('radio', { name: 'cd' }).click()
    await expect(page.getByRole('radio', { name: 'cd' })).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(out, 'guess', 'wrong-feedback.png') })
    await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 30_000 })
  })

  test.describe('recordings', () => {
    for (const role of RECORDED) {
      for (const id of STORIES) {
        test(`plays ${id} (${role})`, async ({ page }) => {
          test.setTimeout(120_000)
          mkdirSync(join(out, 'videos'), { recursive: true })
          const available = await labAvailability(page, role)
          test.skip(!available[id], `${id} is skipped under ${role}`)
          if (id === 'command-playlist') {
            await openQuiz(page, role)
            await page.getByRole('radio', { name: 'git' }).click()
          } else {
            await page.goto(`/story?fixture=${role}&story=${id}`)
            await expect(page.locator('[data-story-player]')).toBeVisible()
          }
          await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
          const video = page.video()
          await page.close()
          await video?.saveAs(join(out, 'videos', `${role}-${id}.webm`))
        })
      }
    }

    test('plays 1.5–1.10 under reduced motion', async ({ page }) => {
      test.setTimeout(240_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await page.goto('/story?fixture=full&reduced=1')
      const player = page.locator('[data-story-player]')
      // Skip ahead to 1.5 with the arrow key (taps would hit story content).
      for (let i = 0; i < 12; i++) {
        if ((await player.getAttribute('data-item')) === 'top-project') break
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(150)
      }
      await expect(player).toHaveAttribute('data-item', 'top-project')
      await expect(player).toHaveAttribute('data-item', 'command-playlist', { timeout: 60_000 })
      await expect(page.getByRole('radio')).toHaveCount(4)
      await page.waitForTimeout(2200)
      await page.getByRole('radio', { name: 'git' }).click()
      await expect(player).toHaveAttribute('data-item', 'celebrity-match', { timeout: 60_000 })
      // Then the player moves on (or ends: act 2 may have no stories yet).
      await expect(page.locator('[data-story-player][data-item="celebrity-match"]')).toHaveCount(
        0,
        { timeout: 60_000 },
      )
      const video = page.video()
      await page.close()
      await video?.saveAs(join(out, 'videos', 'full-act1b-reduced.webm'))
    })
  })
})
