import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

/*
 * P1 engine polish, on /lab/stories (engine demo stories):
 * - the per-story share button: fades in at 70% of a story with a share frame, shares the
 *   pregenerated PNG with the story URL synchronously (navigator.share stubbed), pauses the
 *   player while the sheet is open and resumes after;
 * - Latin KineticText at 375px: lines break only between words.
 * With E2E_EVIDENCE=1 the share run is recorded to <worktree>/evidence/P1/.
 */
const evidence = process.env.E2E_EVIDENCE === '1'
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'P1')

const player = (page: Page) => page.locator('[data-story-player]')
const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '-')

declare global {
  interface Window {
    __p1: {
      shares: { files: { name: string; type: string; size: number }[]; url?: string }[]
      closeShare: (() => void) | null
      log: { what: string; at: number }[]
    }
  }
}

test.use({ video: evidence ? { mode: 'on', size: { width: 393, height: 852 } } : 'off' })

test.describe('per-story share', () => {
  test('fades in at 70%, shares the story PNG and URL, pauses and resumes', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'iPhone 15', 'iPhone profile only')
    test.setTimeout(60_000)
    await page.addInitScript(() => {
      const state: Window['__p1'] = { shares: [], closeShare: null, log: [] }
      window.__p1 = state
      // A share sheet that stays open until the test closes it.
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: (data: ShareData) => {
          state.shares.push({
            files: (data.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size })),
            url: data.url,
          })
          return new Promise<void>((resolve) => {
            state.closeShare = resolve
          })
        },
      })
      // Timestamps: when each story starts and when the share button appears.
      new MutationObserver(() => {
        const root = document.querySelector('[data-story-player]')
        const item = root?.getAttribute('data-item') ?? ''
        const last = state.log.findLast((l) => l.what.startsWith('item:'))
        if (root && last?.what !== `item:${item}`)
          state.log.push({ what: `item:${item}`, at: performance.now() })
        const share = document.querySelector('[data-player-share]')
        const seen = state.log.some((l) => l.what === 'share')
        if (share && !seen) state.log.push({ what: 'share', at: performance.now() })
      }).observe(document, { subtree: true, childList: true, attributes: true })
    })

    await page.goto('/lab/stories?open=1')
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers', { timeout: 5000 })
    const share = page.locator('[data-player-share]')
    await expect(share).toHaveCount(0)
    await expect(share).toBeVisible({ timeout: 8000 })

    // The demo story runs 7s: 70% is 4.9s after it started.
    const log = await page.evaluate(() => window.__p1.log)
    const start = log.find((l) => l.what === 'item:year-in-answers')!.at
    const shown = log.find((l) => l.what === 'share')!.at
    expect(shown - start).toBeGreaterThanOrEqual(4800)
    expect(shown - start).toBeLessThan(6500)
    await expect(share).toHaveAttribute('data-player-share', 'share')
    if (evidence) {
      mkdirSync(out, { recursive: true })
      await page.screenshot({ path: join(out, `share-button-${slug(info.project.name)}.png`) })
    }

    await share.click()
    const shares = await page.evaluate(() => window.__p1.shares)
    expect(shares).toHaveLength(1)
    expect(shares[0]!.files).toHaveLength(1)
    expect(shares[0]!.files[0]!.type).toBe('image/png')
    expect(shares[0]!.files[0]!.size).toBeGreaterThan(10_000)
    const url = new URL(shares[0]!.url!)
    expect(url.searchParams.get('utm_source')).toBe('unwrapped')
    expect(url.searchParams.get('utm_medium')).toBe('card')
    expect(url.searchParams.get('utm_content')).toBe('story-year-in-answers')

    // Paused while the sheet is open: past the story's end, it is still on screen.
    await expect(player(page)).toHaveAttribute('data-paused', 'true')
    await page.waitForTimeout(3000)
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers')

    // Sheet closed: playback resumes and moves on.
    await page.evaluate(() => window.__p1.closeShare?.())
    await expect(player(page)).not.toHaveAttribute('data-paused', 'true')
    await expect(player(page)).toHaveAttribute('data-item', 'universe-composition', {
      timeout: 5000,
    })
    if (evidence) {
      await page.waitForTimeout(1000)
      const video = page.video()
      await page.close()
      await video?.saveAs(join(out, `share-${slug(info.project.name)}.webm`))
    }
  })
})

test.describe('Latin KineticText', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('breaks "So long, and thanks for all the commits." only between words', async ({ page }) => {
    const sentence = 'So long, and thanks for all the commits.'
    await page.goto('/lab/stories?open=1')
    await expect(player(page)).toHaveAttribute('data-item', 'year-in-answers', { timeout: 5000 })
    await page.keyboard.press('ArrowRight')
    await expect(player(page)).toHaveAttribute('data-item', 'universe-composition')
    const latin = page.locator('[data-page="universe-composition"] [data-kinetic-latin]')
    await expect(latin).toBeVisible()
    await page.keyboard.press('Space') // pause: the layout is what matters, not the motion

    const lines = await latin.evaluate((el) => {
      const units = Array.from(el.querySelectorAll<HTMLElement>('[aria-hidden="true"] span span'))
      const rows = new Map<number, string>()
      for (const u of units) {
        const top = Math.round(u.offsetTop)
        rows.set(top, (rows.get(top) ?? '') + (u.textContent ?? ''))
      }
      return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, text]) => text.trim())
    })
    // It wraps at 375px, and every line is made of whole words of the sentence.
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe(sentence)
    const words = sentence.split(' ')
    for (const line of lines) {
      for (const word of line.split(' ')) expect(words).toContain(word)
    }
  })
})
