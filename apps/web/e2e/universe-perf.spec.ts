import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium, devices, expect, test } from '@playwright/test'

import type { UniverseLabHandle } from '../src/universe/lab/universe-lab'

/**
 * Universe frame pacing under a 4x CPU throttle on the Pixel 7 profile, with a
 * Chrome performance trace of 10 s of scene switches (A -> B -> C every 2 s).
 *
 *   UNIVERSE_PERF=1 nice -n 19 pnpm --filter web e2e universe-perf --project="Pixel 7" --workers=1
 *
 * Writes evidence/B1/perf-trace.json and evidence/B1/perf.json. Headless
 * Chromium rasterizes WebGL on the CPU (SwiftShader), so these numbers are a
 * worst case for the CPU side, not a GPU measurement. On a real phone, open
 * /lab/universe?measure=1 (lab build): after 10 s the page prints the same
 * report (mean, p95, dropped frames) for G4.
 */

declare global {
  interface Window {
    __universe?: UniverseLabHandle
  }
}

/** CPU slowdown; the DoD run uses 4. UNIVERSE_PERF_RATE=1 gives an unthrottled baseline. */
const RATE = Number(process.env.UNIVERSE_PERF_RATE ?? 4)
const OUT = process.env.UNIVERSE_PERF_OUT ?? 'perf'

const EVIDENCE = join(import.meta.dirname, '../../../evidence/B1')

test('perf: 10 s of scene switches under CPU throttle', async ({ baseURL }, info) => {
  test.skip(process.env.UNIVERSE_PERF !== '1', 'set UNIVERSE_PERF=1')
  test.skip(info.project.name !== 'Pixel 7', 'Pixel 7 profile only')
  test.setTimeout(120_000)
  mkdirSync(EVIDENCE, { recursive: true })

  // A dedicated Chromium so tracing is available whatever the project's browser.
  const browser = await chromium.launch()
  const context = await browser.newContext({ ...devices['Pixel 7'] })
  const page = await context.newPage()
  try {
    await page.goto(`${baseURL}/lab/universe`)
    await page.waitForFunction(() => window.__universe !== undefined)
    // Let the first frames settle before throttling.
    await page.waitForTimeout(1000)

    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })
    const tracePath = join(EVIDENCE, `${OUT}-trace.json`)
    await browser.startTracing(page, { path: tracePath, screenshots: false })
    const report = await page.evaluate(() => window.__universe!.measure(10_000))
    await browser.stopTracing()
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    const stats = await page.evaluate(() => window.__universe!.renderer.stats)

    const out = {
      profile: 'Pixel 7',
      cpuThrottle: RATE,
      renderer: 'headless Chromium, SwiftShader (CPU) WebGL2',
      ...report,
      finalTier: stats.tier,
      drawingBuffer: `${stats.width}x${stats.height}`,
      trace: tracePath,
    }
    writeFileSync(join(EVIDENCE, `${OUT}.json`), JSON.stringify(out, null, 2))
    console.log(JSON.stringify(out, null, 2))
    expect(report.frames).toBeGreaterThan(0)
  } finally {
    await browser.close()
  }
})
