import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { API, mockWorld } from './c1-mocks'
import { WALL_QUESTIONS } from './c7-wall-questions'
import { forceReducedMotion } from './helpers/reduced-motion'

/*
 * C7 follow-up: the wall is read from the back of a hall (3/13).
 * For each of the 20 mock questions as the hero (with 12 others on the orbits), at 1920×1080:
 * - no text ends in an orphaned last line (1–2 letters or digits; punctuation not counted);
 * - contrast, measured on rendered pixels: the text is made transparent, the frame captured,
 *   and the brightest background pixel inside each text box is compared with the text colour
 *   (Starlight Cream): hero >= 7:1, orbit questions >= 4.5:1.
 * Report: <worktree>/evidence/C7/wall-legibility.json; frame: evidence/C7/wall-1920x1080.png.
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C7')
const CORS = { 'access-control-allow-origin': '*' }
/** Starlight Cream, the text colour (theme.css --color-cream). */
const CREAM = [0xff, 0xf3, 0xe3] as const

test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })

const id = (n: number) => `wallq${String(n).padStart(6, '0')}`

function luminance([r, g, b]: readonly number[]): number {
  const lin = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!)
}
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

interface Box {
  kind: 'hero' | 'orbit'
  text: string
  x: number
  y: number
  width: number
  height: number
  lines: number[]
}

/** Text boxes and their per-line counted graphemes (letters and digits only). */
function readBoxes(page: Page): Promise<Box[]> {
  return page.evaluate(() => {
    const seg = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
    const lines = (el: Element) => {
      const found: { top: number; count: number }[] = []
      const node = el.firstChild
      const text = node?.textContent ?? ''
      for (const { segment, index } of seg.segment(text)) {
        if (!segment.trim()) continue
        const r = document.createRange()
        r.setStart(node!, index)
        r.setEnd(node!, index + segment.length)
        const rect = r.getBoundingClientRect()
        const n = /[\p{L}\p{N}]/u.test(segment) ? 1 : 0
        const line = found.find((l) => Math.abs(l.top - rect.top) < rect.height / 2)
        if (line) line.count += n
        else found.push({ top: rect.top, count: n })
      }
      return found.sort((a, b) => a.top - b.top).map((l) => l.count)
    }
    const boxes = [
      ...[...document.querySelectorAll('[data-wall-text]')].map((el) => ({ el, kind: 'hero' })),
      ...[...document.querySelectorAll('[data-wall-orbit-text]')].map((el) => ({
        el,
        kind: 'orbit',
      })),
    ]
    return boxes.map(({ el, kind }) => {
      // The content box: where glyphs are drawn (the padding around it is the scrim's edge).
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const left = r.left + parseFloat(cs.paddingLeft)
      const top = r.top + parseFloat(cs.paddingTop)
      const width = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const height = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      return {
        kind: kind as 'hero' | 'orbit',
        text: el.textContent ?? '',
        x: Math.round(left),
        y: Math.round(top),
        width: Math.round(width),
        height: Math.round(height),
        lines: lines(el),
      }
    })
  })
}

/** Brightest background luminance inside each box, with all wall text made transparent. */
async function backgroundUnder(page: Page, boxes: Box[]): Promise<number[]> {
  const style = await page.addStyleTag({
    content:
      '[data-wall-text],[data-wall-orbit-text],[data-wall-mark]{color:transparent!important}',
  })
  await page.waitForTimeout(150)
  const shot = await page.screenshot()
  if (process.env.WALL_DEBUG) writeFileSync(join(out, 'wall-text-hidden.png'), shot)
  const png = shot.toString('base64')
  await style.evaluate((el: Element) => el.remove())
  return page.evaluate(
    async ({ png, boxes }) => {
      const img = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${png}`)).blob(),
      )
      const canvas = new OffscreenCanvas(img.width, img.height)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const lin = (v: number) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return boxes.map((b) => {
        const { data } = ctx.getImageData(b.x, b.y, Math.max(1, b.width), Math.max(1, b.height))
        let max = 0
        for (let i = 0; i < data.length; i += 4) {
          const l = 0.2126 * lin(data[i]!) + 0.7152 * lin(data[i + 1]!) + 0.0722 * lin(data[i + 2]!)
          if (l > max) max = l
        }
        return max
      })
    },
    { png, boxes },
  )
}

test('every question: no orphaned line, hero >= 7:1, orbit >= 4.5:1', async ({ context }, info) => {
  test.skip(info.project.name !== 'Pixel 7', 'measured once, on Chromium at 1920x1080')
  test.setTimeout(600_000)
  let list: unknown[] = []
  /**
   * A fresh page per load. Measured under reduced motion: the orbits hold still at their slots
   * (they turn a full circle in 15 minutes otherwise, enough to drift off a box between reading
   * it and capturing the frame); layout, scrims and the dim are the same.
   */
  const openWall = async (reducedMotion: 'reduce' | 'no-preference') => {
    const page = await context.newPage()
    if (reducedMotion === 'reduce') await forceReducedMotion(page)
    if (process.env.WALL_DEBUG) {
      page.on('console', (m) => console.log(`[page] ${m.type()} ${m.text()}`))
      page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`))
      page.on('requestfailed', (r) => console.log(`[failed] ${r.url()}`))
    }
    await mockWorld(page)
    await page.route(`${API}/v1/questions/approved**`, (route) =>
      route.fulfill({ headers: CORS, json: { items: list, next_cursor: null } }),
    )
    // The stream stays quiet: each load shows the list as the server holds it.
    await page.route(`${API}/v1/questions/stream`, (route) =>
      route.fulfill({ status: 204, headers: CORS, body: '' }),
    )
    await page.bringToFront()
    await page.goto('/wall', { waitUntil: 'domcontentloaded' })
    return page
  }

  const cream = luminance(CREAM)
  const report: unknown[] = []
  const failures: string[] = []
  mkdirSync(out, { recursive: true })

  const loads = Number(process.env.WALL_LOADS ?? WALL_QUESTIONS.length)
  for (let k = 0; k < loads; k++) {
    // Newest first: question k in the middle, the next 12 on the orbits.
    list = Array.from({ length: 13 }, (_, i) => {
      const n = (k + i) % WALL_QUESTIONS.length
      return { id: id(n), text: WALL_QUESTIONS[n], approved_at: '2027-03-13T10:00:00+08:00' }
    })
    if (k === 0) {
      // The frame for the report, in full motion.
      const shown = await openWall('no-preference')
      await expect(shown.locator('[data-wall-text][data-settled]')).toBeVisible({ timeout: 15_000 })
      await shown.evaluate(() => document.fonts.ready)
      await shown.waitForTimeout(2500)
      await shown.screenshot({ path: join(out, 'wall-1920x1080.png') })
      await shown.close()
    }
    const page = await openWall('reduce')
    await expect(page.locator('[data-wall-text][data-settled]')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('[data-wall-orbit-text]')).toHaveCount(12)
    await page.evaluate(() => document.fonts.ready)
    // Scene tween (1.4 s) and the dots' fade are over.
    await page.waitForTimeout(1800)

    const boxes = await readBoxes(page)
    const bg = await backgroundUnder(page, boxes)
    await page.close()
    boxes.forEach((b, i) => {
      const r = ratio(cream, bg[i]!)
      const need = b.kind === 'hero' ? 7 : 4.5
      const orphan = b.lines.length > 1 && b.lines.at(-1)! <= 2
      report.push({ load: k, ...b, ratio: Math.round(r * 100) / 100, orphan })
      if (r < need) failures.push(`load ${k} ${b.kind} ${r.toFixed(2)} < ${need}: ${b.text}`)
      if (orphan) failures.push(`load ${k} ${b.kind} orphan ${JSON.stringify(b.lines)}: ${b.text}`)
    })
    writeFileSync(join(out, 'wall-legibility.json'), `${JSON.stringify(report, null, 2)}\n`)
  }

  writeFileSync(join(out, 'wall-legibility.json'), `${JSON.stringify(report, null, 2)}\n`)
  const heroes = report.filter((r) => (r as Box).kind === 'hero')
  expect(heroes).toHaveLength(loads)
  expect(failures).toEqual([])
})
