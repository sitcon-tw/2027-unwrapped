import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import { forceReducedMotion } from './helpers/reduced-motion'

/*
 * P2a polish (V1 report items 2, 8, 9):
 * - F1 home: no horizontal overflow at 375, 393, 430, 1440 and 1920 px; the wordmark fits the
 *   FlowFrame column, and the header and the CTA cluster share its edges.
 * - 2.0, 2.1, 2.5, 2.6: every text run keeps >= 4.5:1 against the pixels its glyphs cover.
 *   The frame is captured twice, text shown and text made transparent; glyph pixels are the
 *   ones that change, and the text colour (alpha blended) is compared with the hidden frame
 *   there; a changed pixel counts for a run only if it is a blend of that run's colour over the
 *   frame (D2: a hero letter's tall box reached into the cream line below and judged its glyphs
 *   in lavender). Measured under reduced motion so the universe holds still between the shots.
 *   The 42 clue (storyboard §E #2, 40% opacity by design) is reported but not asserted.
 * - Stills at p50 and p90 of the touched stories, and home at the three widths.
 * Evidence: <worktree>/evidence/P2a/.
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'P2a')

/** Phones (V1-2) and desktops (coordinator follow-up: the wordmark spilled past the column). */
const SIZES = [
  { width: 375, height: 852 },
  { width: 393, height: 852 },
  { width: 430, height: 932 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const

test.describe('F1 home wordmark (V1-2)', () => {
  for (const size of SIZES) {
    test(`one column, no overflow at ${size.width}x${size.height}`, async ({ page }, info) => {
      await page.setViewportSize(size)
      await page.goto('/')
      const h1 = page.getByRole('heading', { level: 1 })
      await expect(h1).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(1200)
      const m = await page.evaluate(() => {
        const main = document.querySelector('main[data-route="index"]')!
        const cs = getComputedStyle(main)
        const box = main.getBoundingClientRect()
        const column = {
          left: box.left + parseFloat(cs.paddingLeft),
          right: box.right - parseFloat(cs.paddingRight),
        }
        const rect = (el: Element | null) => el!.getBoundingClientRect()
        const start = [...main.querySelectorAll('button')].find((b) =>
          b.className.includes('bg-orbit'),
        )
        return {
          doc: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          inner: window.innerWidth,
          column,
          kicker: rect(main.querySelector('p')).left,
          h1: {
            left: rect(main.querySelector('h1')).left,
            right: rect(main.querySelector('h1')).right,
          },
          start: { left: rect(start!).left, right: rect(start!).right },
          privacy: rect(main.querySelector('a[href$="privacy"]')).left,
        }
      })
      expect(m.doc).toBeLessThanOrEqual(m.inner)
      expect(m.body).toBeLessThanOrEqual(m.inner)
      // The wordmark sits inside the FlowFrame column at every width.
      expect(m.h1.left).toBeGreaterThanOrEqual(m.column.left - 1)
      expect(m.h1.right).toBeLessThanOrEqual(m.column.right + 1)
      // Header and CTA cluster share the column's edges.
      expect(Math.abs(m.kicker - m.column.left)).toBeLessThanOrEqual(1)
      expect(Math.abs(m.start.left - m.column.left)).toBeLessThanOrEqual(1)
      expect(Math.abs(m.start.right - m.column.right)).toBeLessThanOrEqual(1)
      expect(Math.abs(m.privacy - m.column.left)).toBeLessThanOrEqual(1)
      if (info.project.name === 'iPhone 15') {
        mkdirSync(out, { recursive: true })
        await page.screenshot({ path: join(out, `home-${size.width}x${size.height}.png`) })
      }
    })
  }
})

interface Run {
  text: string
  x: number
  y: number
  w: number
  h: number
  color: [number, number, number, number]
  clue: boolean
}

/** Every visible text run in the stage, with its line boxes and its rendered colour. */
function readRuns(page: Page): Promise<Run[]> {
  return page.evaluate(() => {
    const runs: Run[] = []
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const rgba = (css: string): [number, number, number, number] => {
      cv.clearRect(0, 0, 1, 1)
      cv.fillStyle = '#000'
      cv.fillStyle = css
      cv.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = cv.getImageData(0, 0, 1, 1).data
      return [r!, g!, b!, a! / 255]
    }
    const root = document.querySelector('[data-stage]') ?? document.body
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement
      const text = n.textContent?.trim() ?? ''
      if (!text || !el || el.closest('.sr-only,select,option')) continue
      let opacity = 1
      for (let e: Element | null = el; e; e = e.parentElement) {
        opacity *= Number(getComputedStyle(e).opacity)
      }
      const clue = el.closest('.opacity-40') !== null
      if (opacity < 0.9 && !clue) continue
      const cs = getComputedStyle(el)
      const color = rgba(el instanceof SVGElement ? cs.fill : cs.color)
      const range = document.createRange()
      range.selectNodeContents(n)
      for (const r of range.getClientRects()) {
        if (r.width < 2 || r.height < 2) continue
        runs.push({ text, x: r.x, y: r.y, w: r.width, h: r.height, color, clue })
      }
    }
    return runs
  })
}

/** Worst contrast over the pixels each run's glyphs cover. */
async function contrast(page: Page, runs: Run[]) {
  const shown = (await page.screenshot()).toString('base64')
  const style = await page.addStyleTag({
    content:
      'body *{color:transparent!important;-webkit-text-fill-color:transparent!important;' +
      'text-decoration-color:transparent!important;border-color:transparent!important}' +
      'body svg text{fill:transparent!important}',
  })
  await page.waitForTimeout(200)
  const hidden = (await page.screenshot()).toString('base64')
  await style.evaluate((el: Element) => el.remove())
  return page.evaluate(
    async ({ shown, hidden, runs }) => {
      const load = async (b64: string) => {
        const img = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${b64}`)).blob(),
        )
        const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')!
        ctx.drawImage(img, 0, 0)
        return { ctx, k: img.width / window.innerWidth }
      }
      const a = await load(shown)
      const b = await load(hidden)
      const lin = (v: number) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      const lum = (p: number[]) => 0.2126 * lin(p[0]!) + 0.7152 * lin(p[1]!) + 0.0722 * lin(p[2]!)
      return runs.map((r) => {
        const box = [
          Math.round(r.x * b.k),
          Math.round(r.y * b.k),
          Math.max(1, Math.round(r.w * b.k)),
          Math.max(1, Math.round(r.h * b.k)),
        ] as const
        const bg = b.ctx.getImageData(...box).data
        const vis = a.ctx.getImageData(...box).data
        let worst = Infinity
        let glyphs = 0
        for (let i = 0; i < bg.length; i += 4) {
          const diff =
            Math.abs(vis[i]! - bg[i]!) +
            Math.abs(vis[i + 1]! - bg[i + 1]!) +
            Math.abs(vis[i + 2]! - bg[i + 2]!)
          if (diff < 90) continue
          const px = [bg[i]!, bg[i + 1]!, bg[i + 2]!]
          const al = r.color[3]
          const fg = [0, 1, 2].map((j) => al * r.color[j]! + (1 - al) * px[j]!)
          // A run's box can reach into the next line (a tall inline-block hero letter over
          // the name below, D2): count only pixels this run's colour explains, an
          // antialiased blend of fg over bg, not another run's glyphs in another colour.
          const d = [0, 1, 2].map((j) => fg[j]! - px[j]!)
          const v = [vis[i]! - px[0]!, vis[i + 1]! - px[1]!, vis[i + 2]! - px[2]!]
          const dd = d[0]! * d[0]! + d[1]! * d[1]! + d[2]! * d[2]!
          const t =
            dd > 0
              ? Math.min(1, Math.max(0, (d[0]! * v[0]! + d[1]! * v[1]! + d[2]! * v[2]!) / dd))
              : 0
          const off = Math.hypot(v[0]! - t * d[0]!, v[1]! - t * d[1]!, v[2]! - t * d[2]!)
          if (off > 48) continue
          glyphs++
          const lf = lum(fg)
          const lb = lum(px)
          worst = Math.min(worst, (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05))
        }
        return { text: r.text, clue: r.clue, glyphs, ratio: Math.round(worst * 100) / 100 }
      })
    },
    { shown, hidden, runs },
  )
}

/**
 * Every story, at a moment most of its text is on screen (the key-visual redesign: every word
 * keeps its quiet floor and ink halo over the universe, so the bar is the same for all of them).
 */
const CONTRAST = [
  ['full', 'prologue-computing', 0.7],
  ['full', 'first-answer', 0.9],
  ['full', 'month-guess', 0.4],
  ['full', 'year-in-answers', 0.9],
  ['full', 'universe-composition', 0.9],
  ['full', 'tech-age', 0.9],
  ['full', 'top-project', 0.9],
  ['full', 'answer-journeys', 0.9],
  ['full', 'command-playlist', 0.9],
  ['full', 'time-machine', 0.9],
  ['full', 'celebrity-match', 0.9],
  ['no-agent', 'agent-lineup', 0.9],
  ['full', 'agent-lineup', 0.9],
  ['full', 'anger-reasons', 0.9],
  ['full', 'collab-styles', 0.9],
  ['full', 'mostly-harmless', 0.9],
  ['full', 'agent-persona', 0.9],
  ['full', 'universe-twin', 0.5],
  ['full', 'three-whys', 0.9],
  ['full', 'agent-verdict', 0.6],
  ['full', 'bring-your-question', 0.8],
  ['full', 'credits', 0.8],
] as const

test.describe('story text contrast (V1-9, every story)', () => {
  test.use({ viewport: { width: 393, height: 852 } })

  test('every text run of every story keeps >= 4.5:1', async ({ page }, info) => {
    test.skip(info.project.name !== 'Pixel 7', 'measured once, on Chromium')
    test.setTimeout(600_000)
    await forceReducedMotion(page)
    const report: unknown[] = []
    const low: string[] = []
    for (const [fixture, story, freeze] of CONTRAST) {
      await page.goto(`/story?fixture=${fixture}&story=${story}&freeze=${freeze}`)
      await expect(page.locator('[data-stage]').first()).toBeVisible({ timeout: 20_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(2500)
      const runs = await readRuns(page)
      expect(runs.length).toBeGreaterThan(0)
      for (const r of await contrast(page, runs)) {
        report.push({ fixture, story, ...r })
        if (!r.clue && r.glyphs > 0 && r.ratio < 4.5) low.push(`${story}: ${r.text} ${r.ratio}`)
      }
    }
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, 'contrast.json'), JSON.stringify(report, null, 1))
    expect(low).toEqual([])
  })
})

const STILLS = [
  ['full', 'three-whys'],
  ['sparse', 'three-whys'],
  ['full', 'mostly-harmless'],
  ['no-agent', 'agent-lineup'],
  ['full', 'agent-lineup'],
  ['full', 'agent-persona'],
  ['full', 'universe-twin'],
] as const

test.describe('stills at p50 and p90', () => {
  test('touched stories', async ({ page }, info) => {
    test.skip(info.project.name !== 'iPhone 15', 'stills once, on the iPhone 15 profile')
    test.setTimeout(180_000)
    mkdirSync(join(out, 'frames'), { recursive: true })
    for (const [fixture, story] of STILLS) {
      // 3.1 also at p95: p90 is the instant the number row arrives, p95 shows the third beat gone.
      for (const p of story === 'three-whys' ? [0.5, 0.9, 0.95] : [0.5, 0.9]) {
        await page.goto(`/story?fixture=${fixture}&story=${story}&freeze=${p}`)
        await expect(page.locator('[data-stage]').first()).toBeVisible({ timeout: 20_000 })
        await page.waitForTimeout(2500)
        await page.screenshot({
          path: join(out, 'frames', `${fixture}-${story}-p${Math.round(p * 100)}.png`),
        })
      }
    }
  })
})
