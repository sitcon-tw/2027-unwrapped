import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import type { UniverseStats } from '../src/universe'
import type { UniverseLabHandle } from '../src/universe/lab/universe-lab'
import { forceReducedMotion } from './helpers/reduced-motion'

// The universe renderer (B1) on /lab/universe. Needs a build with VITE_LAB=1.

const EVIDENCE = join(import.meta.dirname, '../../../evidence/B1')

declare global {
  interface Window {
    __universe?: UniverseLabHandle
  }
}

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`/lab/universe${query}`)
  await page.waitForFunction(() => window.__universe !== undefined)
}

function stats(page: Page): Promise<UniverseStats> {
  return page.evaluate(() => window.__universe!.renderer.stats)
}

test.describe('universe renderer', () => {
  test('runs on WebGL2 and animates', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await open(page)
    await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(5)
    const s = await stats(page)
    expect(s.mode).toBe('webgl2')
    expect(s.running).toBe(true)
    // Drawing buffer = CSS size x min(DPR, 2).
    const css = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])
    const dpr = Math.min(2, css[2]!)
    expect(s.width).toBe(Math.round(css[0]! * dpr))
    expect(s.height).toBe(Math.round(css[1]! * dpr))
    expect(errors).toEqual([])
  })

  test('same seed gives the same pixels; another seed does not', async ({ page }) => {
    await open(page)
    const hash = (id: 'A' | 'B' | 'C', seed?: number) =>
      page.evaluate(([id, seed]) => window.__universe!.renderHash(id, 270, 480, seed), [
        id,
        seed,
      ] as const)
    for (const id of ['A', 'B', 'C'] as const) {
      const first = await hash(id)
      expect(await hash(id)).toBe(first)
    }
    expect(await hash('C', 7)).not.toBe(await hash('C', 8))
  })

  test('renders offscreen at every card size', async ({ page }) => {
    await open(page)
    const sizes = await page.evaluate(async () => {
      const u = window.__universe!
      const out: [number, number][] = []
      for (const [w, h] of [
        [1080, 1920],
        [1080, 1350],
        [1200, 630],
      ] as const) {
        const bitmap = await u.renderer.renderOffscreen(u.presets.C, w, h)
        out.push([bitmap.width, bitmap.height])
        bitmap.close()
      }
      return out
    })
    expect(sizes).toEqual([
      [1080, 1920],
      [1080, 1350],
      [1200, 630],
    ])
  })

  test('survives context loss and restore', async ({ page }) => {
    await open(page)
    await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(2)
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid=universe-canvas]')!
      const gl = canvas.getContext('webgl2')!
      const ext = gl.getExtension('WEBGL_lose_context')!
      ;(window as unknown as { __lose: WEBGL_lose_context }).__lose = ext
      ext.loseContext()
    })
    await expect.poll(async () => (await stats(page)).mode).toBe('lost')
    const lost = await stats(page)
    expect(lost.running).toBe(false)
    expect(lost.contextLosses).toBe(1)
    // No frames while lost.
    await page.waitForTimeout(300)
    expect((await stats(page)).frames).toBe(lost.frames)

    await page.evaluate(() =>
      (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext(),
    )
    await expect.poll(async () => (await stats(page)).contextRestores).toBe(1)
    const restored = await stats(page)
    expect(restored.mode).toBe('webgl2')
    await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(restored.frames + 3)
    expect((await stats(page)).running).toBe(true)
  })

  test('reduced motion draws exactly one still per scene', async ({ page }) => {
    await forceReducedMotion(page)
    await open(page)
    await expect.poll(async () => (await stats(page)).frames).toBe(1)
    await page.waitForTimeout(600)
    let s = await stats(page)
    expect(s.frames).toBe(1)
    expect(s.running).toBe(false)

    await page.evaluate(() => window.__universe!.setPreset('C'))
    await expect.poll(async () => (await stats(page)).frames).toBe(2)
    await page.waitForTimeout(600)
    s = await stats(page)
    expect(s.frames).toBe(2)
    expect(s.running).toBe(false)
  })

  test('reduced motion crossfades the old still into the new one, then stops', async ({ page }) => {
    await forceReducedMotion(page)
    await open(page)
    await expect.poll(async () => (await stats(page)).frames).toBe(1)

    await page.evaluate(() => window.__universe!.setPreset('C'))
    await expect.poll(async () => (await stats(page)).frames).toBe(2)
    // The overlay holds the previous still (not blank) and fades over duration.crossfade.
    const fade = await page.evaluate(() => {
      const overlay = document.querySelector<HTMLCanvasElement>('[data-testid=universe-crossfade]')!
      const [animation] = overlay.getAnimations()
      const data = overlay.getContext('2d')!.getImageData(0, 0, overlay.width, overlay.height).data
      let lit = 0
      for (let i = 0; i < data.length; i += 4)
        if (data[i]! + data[i + 1]! + data[i + 2]! > 200) lit++
      return {
        duration: animation?.effect?.getTiming().duration,
        state: animation?.playState,
        lit,
      }
    })
    expect(fade.duration).toBe(300)
    expect(fade.state).toBe('running')
    expect(fade.lit).toBeGreaterThan(1000)

    await page.waitForTimeout(700)
    const after = await page.evaluate(() => {
      const overlay = document.querySelector<HTMLCanvasElement>('[data-testid=universe-crossfade]')!
      return getComputedStyle(overlay).opacity
    })
    expect(after).toBe('0')
    const s = await stats(page)
    expect(s.frames).toBe(2)
    expect(s.running).toBe(false)

    // Driving the lit ratio under reduced motion still only draws stills.
    await page.evaluate(() => window.__universe!.renderer.setLitRatio(0.3))
    await expect.poll(async () => (await stats(page)).frames).toBe(3)
    await page.waitForTimeout(300)
    expect((await stats(page)).running).toBe(false)
  })

  test('falls back to Canvas2D without WebGL2', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await open(page, '?fallback=1')
    await expect.poll(async () => (await stats(page)).frames).toBe(1)
    const s = await stats(page)
    expect(s.mode).toBe('canvas2d')
    expect(s.running).toBe(false)
    // The still is not blank: some cells are well above the background.
    const lit = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid=universe-canvas]')!
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let n = 0
      for (let i = 0; i < data.length; i += 4) if (data[i]! + data[i + 1]! + data[i + 2]! > 200) n++
      return n
    })
    expect(lit).toBeGreaterThan(1000)
    expect(errors).toEqual([])
  })

  test('pause() and a hidden tab stop the loop', async ({ page }) => {
    await open(page)
    await expect.poll(async () => (await stats(page)).running).toBe(true)
    await page.evaluate(() => window.__universe!.renderer.pause())
    const paused = await stats(page)
    expect(paused.running).toBe(false)
    await page.waitForTimeout(300)
    expect((await stats(page)).frames).toBe(paused.frames)
    await page.evaluate(() => window.__universe!.renderer.resume())
    await expect.poll(async () => (await stats(page)).running).toBe(true)

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect((await stats(page)).running).toBe(false)
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect.poll(async () => (await stats(page)).running).toBe(true)
  })
})

// DoD evidence: each preset's 1080x1920 offscreen still beside its CONCEPT.jpg card.
// UNIVERSE_EVIDENCE=1 pnpm --filter web e2e universe.spec.ts --project="Pixel 7"
test('evidence: presets beside CONCEPT.jpg', async ({ page }, info) => {
  test.skip(process.env.UNIVERSE_EVIDENCE !== '1', 'set UNIVERSE_EVIDENCE=1')
  test.skip(info.project.name !== 'Pixel 7', 'one browser is enough')
  test.setTimeout(180_000)
  await open(page)
  mkdirSync(EVIDENCE, { recursive: true })
  const concept = readFileSync(join(import.meta.dirname, '../../../CONCEPT.jpg')).toString('base64')
  // Card rectangles in CONCEPT.jpg (3560x2136): each card is about 1080x1920.
  const cards = { A: 80, B: 1240, C: 2400 } as const
  for (const id of ['A', 'B', 'C'] as const) {
    const still = await page.evaluate((id) => window.__universe!.renderPng(id, 1080, 1920), id)
    writeFileSync(
      join(EVIDENCE, `offscreen-${id}.png`),
      Buffer.from(still.split(',')[1]!, 'base64'),
    )
    const side = await page.evaluate(
      async ({ still, concept, x }) => {
        const load = async (src: string) => {
          const img = new Image()
          img.src = src
          await img.decode()
          return img
        }
        const [ours, ref] = await Promise.all([
          load(still),
          load(`data:image/jpeg;base64,${concept}`),
        ])
        const canvas = document.createElement('canvas')
        canvas.width = 1080 * 2 + 40
        canvas.height = 1920
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = '#e9e5de'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(ref, x, 80, 1080, 1920, 0, 0, 1080, 1920)
        ctx.drawImage(ours, 1080 + 40, 0)
        return canvas.toDataURL('image/png')
      },
      { still, concept, x: cards[id] },
    )
    writeFileSync(join(EVIDENCE, `compare-${id}.png`), Buffer.from(side.split(',')[1]!, 'base64'))
  }
})
