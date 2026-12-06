import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { labAvailability, saveSharePng } from './helpers/story-lab'

/*
 * C4: act 3 stories 3.1–3.4 on /story, driven by the lab flags
 * (?fixture=, ?story=, ?freeze=, ?reduced=; lab builds only; offline services).
 *
 * Evidence only, off by default (E2E_EVIDENCE=1), iPhone 15 only, written to
 * <worktree>/evidence/C4/:
 * - videos/<fixture>-<story>.webm  one real-time recording per story, full and sparse
 *   (3.2 picks the second verdict, 3.3 types a question and takes the cards,
 *   3.4 taps the 42 thirteen times)
 * - videos/full-act3-reduced.webm  the act card and 3.1–3.4 under reduced motion
 * - frames/<fixture>-<story>-p<10|50|90>.png  stills at progress 0.1, 0.5, 0.9
 * - flow/*.png  3.2 before and after the pick, 3.3 empty and typed, 3.4 egg stages
 * - share/<fixture>-<story>-<size>.png  each shareFrame() through the lab template
 * - available.json  available() per story under all five fixtures
 */
const STORIES = ['three-whys', 'agent-verdict', 'bring-your-question', 'credits'] as const
const ROLES = ['full', 'no-agent', 'no-github', 'github-only', 'sparse'] as const
const RECORDED = ['full', 'sparse'] as const
const FREEZE = [0.1, 0.5, 0.9] as const

const enabled = process.env.E2E_EVIDENCE === '1'
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C4')

test.use({ video: enabled ? { mode: 'on', size: { width: 393, height: 852 } } : 'off' })

const player = (page: Page) => page.locator('[data-story-player]')

async function open(page: Page, role: string, id: string) {
  await page.goto(`/story?fixture=${role}&story=${id}`)
  // The QUESTION act card plays first (3.2s).
  await expect(player(page)).toHaveAttribute('data-item', id, { timeout: 20_000 })
}

/** Play a story through, answering what it asks. */
async function playThrough(page: Page, id: string) {
  if (id === 'agent-verdict') {
    await expect(page.getByRole('radio')).not.toHaveCount(0)
    await page.waitForTimeout(2400)
    await page.getByRole('radio').nth(1).click()
  } else if (id === 'bring-your-question') {
    await page.waitForTimeout(2400)
    const input = page.getByLabel('你最想問的問題')
    await input.fill('')
    await input.pressSequentially('為什麼答案越多，問題也越多？', { delay: 60 })
    await input.blur()
    await page.getByRole('button', { name: '拿走我的卡' }).click()
  } else if (id === 'credits') {
    await page.waitForTimeout(1900)
    for (let i = 0; i < 13; i++) await page.getByRole('button', { name: '42' }).click()
  }
}

test.describe('C4 evidence', () => {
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
    expect(table['no-agent']).toEqual({
      'three-whys': false,
      'agent-verdict': false,
      'bring-your-question': true,
      credits: true,
    })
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
          await page.waitForTimeout(400)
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

  test('flows: verdict pick, question, 42 egg', async ({ page }) => {
    test.setTimeout(180_000)
    mkdirSync(join(out, 'flow'), { recursive: true })
    const shot = (name: string) => page.screenshot({ path: join(out, 'flow', `${name}.png`) })

    await open(page, 'full', 'agent-verdict')
    await page.waitForTimeout(2400)
    await shot('3.2-waiting')
    await page.getByRole('radio').nth(1).click()
    await expect(page.getByRole('radio').nth(1)).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(900)
    await shot('3.2-picked')

    await open(page, 'full', 'bring-your-question')
    await page.waitForTimeout(2400)
    await shot('3.3-draft')
    const input = page.getByLabel('你最想問的問題')
    await input.fill('')
    await page.waitForTimeout(400)
    await shot('3.3-empty-starters')
    await page.getByRole('button', { name: '如果……會怎樣？' }).click()
    await page.waitForTimeout(400)
    await shot('3.3-starter-inserted')

    await open(page, 'full', 'credits')
    await page.waitForTimeout(1900)
    await shot('3.4-credits')
    for (let i = 0; i < 12; i++) await page.getByRole('button', { name: '42' }).click()
    await page.waitForTimeout(200)
    await shot('3.4-twelve-taps')
    await page.getByRole('button', { name: '42' }).click()
    await page.waitForTimeout(700)
    await shot('3.4-egg-multiply')
    await page.waitForTimeout(2400)
    await shot('3.4-egg-add')
    await page.waitForTimeout(1800)
    await shot('3.4-egg-date')
    // Held for 3s after the date, then the credits play out.
    await expect(player(page)).toHaveAttribute('data-paused', '')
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
          await open(page, role, id)
          await playThrough(page, id)
          await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
          const video = page.video()
          await page.close()
          await video?.saveAs(join(out, 'videos', `${role}-${id}.webm`))
        })
      }
    }

    test('plays act 3 under reduced motion', async ({ page }) => {
      test.setTimeout(240_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await page.goto('/story?fixture=full&reduced=1')
      // Skip ahead to the QUESTION card with the arrow key.
      for (let i = 0; i < 40; i++) {
        if ((await player(page).getAttribute('data-item')) === 'act-3') break
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(120)
      }
      await expect(player(page)).toHaveAttribute('data-item', 'three-whys', { timeout: 20_000 })
      for (const id of STORIES) {
        await expect(player(page)).toHaveAttribute('data-item', id, { timeout: 30_000 })
        await playThrough(page, id)
      }
      await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
      const video = page.video()
      await page.close()
      await video?.saveAs(join(out, 'videos', 'full-act3-reduced.webm'))
    })
  })
})
