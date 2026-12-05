import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { labAvailability, saveSharePng } from './helpers/story-lab'

/*
 * C3: act 2 stories 2.1–2.6 (and 2.0 in 2.1's slot) on /story, driven by the
 * lab flags (?fixture=, ?story=, ?freeze=, ?reduced=, ?twin=; lab builds only).
 *
 * Evidence only, off by default (E2E_EVIDENCE=1), iPhone 15 only, written to
 * <worktree>/evidence/C3/:
 * - available.json  available() per story under all five fixtures
 * - frames/<fixture>-<story>-p<10|50|90>.png  stills at progress 0.1, 0.5, 0.9
 *   (2.6 with ?twin=not-joined; plus twin-<state>-p90.png for waiting and matched)
 * - share/<fixture>-<story>-<size>.png  each shareFrame() through the lab template
 * - videos/<fixture>-<story>.webm  one real-time recording per story, full and sparse
 * - videos/twin-<flow>.webm  2.6: join (18+ gate, city) → waiting, decline, matched
 * - videos/no-agent-act2.webm  the whole act under no-agent: CONNECT, 2.0, then act 3
 * - videos/full-act2-reduced.webm  act 2 under reduced motion
 */
const STORIES = [
  'agent-lineup',
  'anger-reasons',
  'collab-styles',
  'mostly-harmless',
  'agent-persona',
  'universe-twin',
] as const
const ROLES = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse'] as const
const STILLS = ['full', 'sparse', 'no-agent'] as const
const RECORDED = ['full', 'sparse'] as const
const FREEZE = [0.1, 0.5, 0.9] as const

const enabled = process.env.E2E_EVIDENCE === '1'
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C3')

test.use({ video: enabled ? { mode: 'on', size: { width: 393, height: 852 } } : 'off' })

/** Lab URL for one story; 2.6 needs mocked online services to play at all. */
function storyUrl(role: string, id: string, extra = '') {
  const twin = id === 'universe-twin' && !extra.includes('twin=') ? '&twin=not-joined' : ''
  return `/story?fixture=${role}&story=${id}${twin}${extra}`
}

async function saveVideo(page: Page, name: string) {
  const video = page.video()
  await page.close()
  await video?.saveAs(join(out, 'videos', `${name}.webm`))
}

/** Open 2.6's invitation and wait for its controls to settle. */
async function openInvite(page: Page) {
  await page.goto(storyUrl('full', 'universe-twin'))
  const player = page.locator('[data-story-player]')
  await expect(player).toHaveAttribute('data-item', 'universe-twin', { timeout: 15_000 })
  await expect(page.locator('[data-twin-join]')).toBeVisible()
  await page.waitForTimeout(1500)
  return player
}

test.describe('C3 evidence', () => {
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
    expect(Object.values(table['quiz-only']!).some(Boolean)).toBe(false)
    // No agent: only 2.1's slot (as 2.0).
    expect(Object.entries(table['no-agent']!).filter(([, v]) => v)).toEqual([
      ['agent-lineup', true],
    ])
  })

  for (const role of STILLS) {
    test(`stills at 0.1 / 0.5 / 0.9 and share frames (${role})`, async ({ page }) => {
      test.setTimeout(240_000)
      mkdirSync(join(out, 'frames'), { recursive: true })
      mkdirSync(join(out, 'share'), { recursive: true })
      const available = await labAvailability(page, role)
      for (const id of STORIES) {
        if (!available[id]) continue
        for (const p of FREEZE) {
          await page.goto(storyUrl(role, id, `&freeze=${p}`))
          await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 10_000 })
          await page.waitForTimeout(300)
          await page.screenshot({
            path: join(out, 'frames', `${role}-${id}-p${Math.round(p * 100)}.png`),
          })
        }
        if (id === 'universe-twin') continue // shareable only once matched (below)
        for (const size of ['9x16', '4x5'] as const) {
          await saveSharePng(page, id, size, join(out, 'share', `${role}-${id}-${size}.png`))
        }
      }
    })
  }

  test('2.6 stills: waiting and matched', async ({ page }) => {
    mkdirSync(join(out, 'frames'), { recursive: true })
    for (const state of ['waiting', 'matched'] as const) {
      await page.goto(storyUrl('full', 'universe-twin', `&twin=${state}&freeze=0.9`))
      await expect(page.locator('main[data-ready]')).toBeAttached({ timeout: 10_000 })
      await expect(page.locator(`[data-twin-view="${state}"]`)).toBeAttached()
      await page.waitForTimeout(300)
      await page.screenshot({ path: join(out, 'frames', `twin-${state}-p90.png`) })
    }
  })

  test.describe('recordings', () => {
    for (const role of RECORDED) {
      for (const id of STORIES) {
        if (id === 'universe-twin') continue // recorded per flow below
        test(`plays ${id} (${role})`, async ({ page }) => {
          test.setTimeout(120_000)
          mkdirSync(join(out, 'videos'), { recursive: true })
          const available = await labAvailability(page, role)
          test.skip(!available[id], `${id} is skipped under ${role}`)
          await page.goto(storyUrl(role, id))
          await expect(page.locator('[data-story-player]')).toBeVisible()
          await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
          await saveVideo(page, `${role}-${id}`)
        })
      }
    }

    test('2.6 join: the 18+ gate, a city, then waiting', async ({ page }) => {
      test.setTimeout(120_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await openInvite(page)
      const joinButton = page.locator('[data-twin-join]')
      await expect(joinButton).toBeDisabled()
      await page.locator('[data-twin-city]').selectOption('TXG')
      await page.waitForTimeout(600)
      await expect(joinButton).toBeDisabled()
      await page.locator('[data-twin-adult]').click()
      await page.waitForTimeout(600)
      await expect(joinButton).toBeEnabled()
      await joinButton.click()
      await expect(page.locator('[data-twin-view="waiting"]')).toBeAttached()
      await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
      await saveVideo(page, 'twin-join-waiting')
    })

    test('2.6 decline', async ({ page }) => {
      test.setTimeout(120_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await openInvite(page)
      await page.locator('[data-twin-decline]').click()
      await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
      await saveVideo(page, 'twin-decline')
    })

    test('2.6 matched', async ({ page }) => {
      test.setTimeout(120_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await page.goto(storyUrl('full', 'universe-twin', '&twin=matched'))
      await expect(page.locator('[data-twin-view="matched"]')).toBeAttached({ timeout: 15_000 })
      await expect(page.locator('main[data-ended]')).toBeAttached({ timeout: 60_000 })
      await saveVideo(page, 'twin-matched')
    })

    test('no-agent: the whole act is CONNECT, 2.0, then act 3', async ({ page }) => {
      test.setTimeout(240_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await page.goto('/story?fixture=no-agent')
      const player = page.locator('[data-story-player]')
      await expect(player).toBeVisible({ timeout: 15_000 })
      // Fast-forward through act 1 with the next-act key path: arrow until the act 2 card.
      for (let i = 0; i < 30; i++) {
        if ((await player.getAttribute('data-item')) === 'act-2') break
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(150)
      }
      await expect(player).toHaveAttribute('data-item', 'act-2')
      await expect(player).toHaveAttribute('data-item', 'agent-lineup', { timeout: 10_000 })
      // Nothing else of act 2 plays: after 2.0 the player goes straight to act 3.
      // Timeouts are generous: under recording load the player's clock (capped per
      // frame) runs about 3x slower than the wall clock, so 5s of 2.0 can take 15s+.
      await expect(player).toHaveAttribute('data-item', 'act-3', { timeout: 60_000 })
      await page.waitForTimeout(2000)
      await saveVideo(page, 'no-agent-act2')
    })

    test('act 2 under reduced motion', async ({ page }) => {
      test.setTimeout(360_000)
      mkdirSync(join(out, 'videos'), { recursive: true })
      await page.goto('/story?fixture=full&reduced=1&twin=matched')
      const player = page.locator('[data-story-player]')
      await expect(player).toBeVisible({ timeout: 15_000 })
      for (let i = 0; i < 30; i++) {
        if ((await player.getAttribute('data-item')) === 'act-2') break
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(150)
      }
      await expect(player).toHaveAttribute('data-item', 'agent-lineup', { timeout: 20_000 })
      await expect(player).toHaveAttribute('data-item', 'universe-twin', { timeout: 180_000 })
      // A matched twin plays through (no question) and the player moves on to act 3.
      await expect(player).toHaveAttribute('data-item', 'act-3', { timeout: 60_000 })
      await saveVideo(page, 'full-act2-reduced')
    })
  })
})
