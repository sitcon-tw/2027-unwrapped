import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import type { CardsLabHandle } from '../src/cards/compositor/lab/cards-lab'

// The share-card compositor (B7) on /lab/cards. Needs a build with VITE_LAB=1.

const EVIDENCE = join(import.meta.dirname, '../../../evidence/B7')

declare global {
  interface Window {
    __cards?: CardsLabHandle
  }
}

async function open(page: Page): Promise<void> {
  await page.goto('/lab/cards')
  await page.waitForFunction(() => window.__cards !== undefined)
}

function slug(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '-')
}

function savePng(dataUrl: string, file: string): Buffer {
  const buf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
  mkdirSync(EVIDENCE, { recursive: true })
  writeFileSync(join(EVIDENCE, file), buf)
  return buf
}

test.describe('share-card compositor', () => {
  test('exports 1080x1920 and 1080x1350 PNGs', async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await open(page)
    const project = slug(info.project.name)
    for (const [demo, size, debug] of [
      ['c-like', '9x16', true],
      ['c-like', '9x16', false],
      ['demo', '9x16', true],
      ['demo', '4x5', false],
    ] as const) {
      const url = await page.evaluate(([d, s, g]) => window.__cards!.renderPng(d, s, g), [
        demo,
        size,
        debug,
      ] as const)
      const buf = savePng(url, `${demo}-${size}${debug ? '-debug' : ''}-${project}.png`)
      // PNG IHDR: width and height, big-endian, at bytes 16..24.
      expect(buf.readUInt32BE(16)).toBe(1080)
      expect(buf.readUInt32BE(20)).toBe(size === '9x16' ? 1920 : 1350)
    }
    // The preview on screen is the card canvas itself.
    const canvas = page.getByTestId('card-canvas')
    await expect(canvas).toHaveAttribute('data-ready', 'true')
    expect(await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([
      1080, 1920,
    ])
    await page.screenshot({ path: join(EVIDENCE, `lab-${project}.png`), fullPage: true })
    expect(errors).toEqual([])
  })

  test('times one 1080x1920 card', async ({ page }, info) => {
    await open(page)
    // First run warms fonts and shader compilation; report it separately.
    const runs: number[] = []
    for (let i = 0; i < 4; i++) {
      runs.push(await page.evaluate(() => window.__cards!.time('c-like', '9x16')))
    }
    const warm = runs.slice(1).sort((a, b) => a - b)
    const report = {
      project: info.project.name,
      note: 'composeCard: universe offscreen + fonts + layout + PNG encode, headless on the dev host',
      firstMs: Math.round(runs[0]!),
      warmMedianMs: Math.round(warm[1]!),
      runsMs: runs.map(Math.round),
    }
    mkdirSync(EVIDENCE, { recursive: true })
    writeFileSync(
      join(EVIDENCE, `timing-${slug(info.project.name)}.json`),
      JSON.stringify(report, null, 2),
    )
    expect(runs[0]).toBeGreaterThan(0)
  })
})
