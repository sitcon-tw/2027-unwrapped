import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

import {
  type Browser,
  type BrowserContext,
  type CDPSession,
  chromium,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'
import { flowCopy as c } from '@unwrapped/content/copy/flow'

import { GOLDEN, mockBackend } from './helpers/d2-backend'
import { evidenceDir, player } from './helpers/d2-flow'

/*
 * D2 performance budget (e2e/perf/budget.json), on the Pixel 7 profile in Chromium:
 *
 * 1. Home initial JS: every script the production build's index.html loads (entry and
 *    modulepreloads), gzip -9, must stay under homeInitialJsGzipBytes (180 KiB). Also checked
 *    on the wire: scripts fetched before `load`.
 * 2. Home LCP and TBT under Lighthouse's mobile throttling (slow 4G, 4x CPU), median of 3.
 *    Lighthouse itself is not a dependency: apps/web/lighthouserc.json carries the same budget
 *    for D4's CI run.
 * 3. 30 s of story playback under 4x CPU, tapping on after 2.5 s on each page (one act card ends
 *    on its own): a Chrome trace, frame intervals and long tasks. At least 8 switches; no long
 *    task over 50 ms may overlap one (F5 -> P0 and story to story).
 *    Mean frame time is recorded; this machine has no GPU (WebGL runs on SwiftShader), so it
 *    is asserted only with PERF_STRICT_FPS=1 on a machine with one. G4 measures real fps with
 *    e2e/perf/fps-probe.js.
 * Chromium is launched with GPU compositing on SwiftShader (see GPU_ARGS).
 * Report: <worktree>/evidence/D2/perf/report.json, trace: perf/playback-trace.json.
 */

const WEB = join(import.meta.dirname, '..')
const budget = JSON.parse(readFileSync(join(import.meta.dirname, 'perf/budget.json'), 'utf8')) as {
  homeInitialJsGzipBytes: number
  lcpMs: number
  tbtMs: number
  transitionLongTaskMs: number
  playbackMeanFrameMs: number
  playbackSeconds: number
  throttling: { cpuSlowdown: number; latencyMs: number; downloadKbps: number; uploadKbps: number }
}

const reportPath = () => join(evidenceDir('perf'), 'report.json')
function report(key: string, value: unknown) {
  let all: Record<string, unknown> = {}
  try {
    all = JSON.parse(readFileSync(reportPath(), 'utf8')) as Record<string, unknown>
  } catch {
    // first entry
  }
  all[key] = value
  writeFileSync(reportPath(), JSON.stringify(all, null, 2))
}

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only (CDP, tracing)')

test('home initial JS stays under the gzip budget', () => {
  test.setTimeout(180_000)
  // The shipped build, without the lab (the e2e server's build has VITE_LAB=1).
  const dist = mkdtempSync(join(tmpdir(), 'd2-budget-'))
  execFileSync(
    'nice',
    ['-n', '19', 'pnpm', 'exec', 'vite', 'build', '--outDir', dist, '--emptyOutDir'],
    {
      cwd: WEB,
      env: { ...process.env, VITE_LAB: '' },
      stdio: 'ignore',
    },
  )
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  const scripts = [
    ...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g),
    ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g),
  ].map((m) => m[1]!)
  expect(scripts.length).toBeGreaterThan(0)
  const sizes = Object.fromEntries(
    scripts.map((s) => {
      const file = join(dist, s.replace(/^\//, ''))
      return [s, gzipSync(readFileSync(file), { level: 9 }).length]
    }),
  )
  const total = Object.values(sizes).reduce((a, b) => a + b, 0)
  rmSync(dist, { recursive: true, force: true })
  report('homeInitialJs', { total, budget: budget.homeInitialJsGzipBytes, sizes })
  expect(total).toBeLessThan(budget.homeInitialJsGzipBytes)
})

interface PerfWindow {
  __perf: {
    lcp: number
    fcp: number
    longTasks: { start: number; duration: number }[]
  }
}

async function throttle(cdp: CDPSession, network: boolean) {
  const t = budget.throttling
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: t.cpuSlowdown })
  if (!network) return
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: t.latencyMs,
    downloadThroughput: (t.downloadKbps * 1024) / 8,
    uploadThroughput: (t.uploadKbps * 1024) / 8,
  })
}

/** Observers for LCP, FCP and long tasks from the first script on. */
async function observe(context: BrowserContext) {
  await context.addInitScript(() => {
    const perf: PerfWindow['__perf'] = { lcp: 0, fcp: 0, longTasks: [] }
    ;(window as unknown as PerfWindow).__perf = perf
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) perf.lcp = e.startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        if (e.name === 'first-contentful-paint') perf.fcp = e.startTime
    }).observe({ type: 'paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        perf.longTasks.push({ start: e.startTime, duration: e.duration })
    }).observe({ type: 'longtask', buffered: true })
  })
}

async function pixel7(browser: Browser) {
  const context = await browser.newContext({ ...devices['Pixel 7'] })
  await observe(context)
  const page = await context.newPage()
  await mockBackend(page)
  return { context, page }
}

/**
 * This machine has no GPU. Headless Chromium then composites in software and reads the WebGL
 * canvas back from SwiftShader on every frame (GLES2::ReadPixels in the commit), about 240 ms
 * of blocked main thread per frame at 4x CPU, while the app's own JS is about 1 ms per frame
 * (see e2e/perf/README.md). A phone composites on its GPU and never does that readback.
 * GPU compositing on SwiftShader removes the artefact and keeps the main-thread work real.
 */
const GPU_ARGS = [
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--enable-gpu-compositing',
]

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!

test('home LCP and TBT under Lighthouse mobile throttling', async ({ baseURL }) => {
  test.setTimeout(240_000)
  const browser = await chromium.launch({ args: GPU_ARGS })
  const runs: {
    quiet: boolean
    longTasks: number[][]
    lcp: number
    fcp: number
    tbt: number
    scriptsBeforeLoad: number
  }[] = []
  try {
    for (let run = 0; run < 3; run++) {
      const { context, page } = await pixel7(browser)
      const cdp = await context.newCDPSession(page)
      await throttle(cdp, true)
      const scripts: Promise<number>[] = []
      let loaded = false
      page.on('response', (r) => {
        if (!loaded && r.request().resourceType() === 'script' && r.url().startsWith(baseURL!))
          scripts.push(
            r
              .body()
              .then((b) => gzipSync(b, { level: 9 }).length)
              .catch(() => 0),
          )
      })
      await page.goto(`${baseURL}/`, { waitUntil: 'load', timeout: 60_000 })
      loaded = true
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      // Lighthouse's TTI needs a 5 s window without long tasks; stop waiting at 25 s (its
      // trace would end there too) and record whether the page ever went quiet.
      const quiet = await page
        .waitForFunction(
          () => {
            const p = (window as unknown as PerfWindow).__perf
            const last = p.longTasks.reduce((t, l) => Math.max(t, l.start + l.duration), p.fcp)
            return performance.now() - last > 5000
          },
          undefined,
          { timeout: 25_000, polling: 250 },
        )
        .then(() => true)
        .catch(() => false)
      const perf = await page.evaluate(() => (window as unknown as PerfWindow).__perf)
      const tbt = perf.longTasks
        .filter((l) => l.start >= perf.fcp)
        .reduce((t, l) => t + Math.max(0, l.duration - 50), 0)
      const sizes = await Promise.all(scripts)
      runs.push({
        quiet,
        longTasks: perf.longTasks.map((l) => [Math.round(l.start), Math.round(l.duration)]),
        lcp: Math.round(perf.lcp),
        fcp: Math.round(perf.fcp),
        tbt: Math.round(tbt),
        scriptsBeforeLoad: sizes.reduce((a, b) => a + b, 0),
      })
      await context.close()
    }
  } finally {
    await browser.close()
  }
  const result = {
    lcp: median(runs.map((r) => r.lcp)),
    tbt: median(runs.map((r) => r.tbt)),
    scriptsBeforeLoad: median(runs.map((r) => r.scriptsBeforeLoad)),
    runs,
    budget: { lcp: budget.lcpMs, tbt: budget.tbtMs },
  }
  report('home', result)
  expect(result.scriptsBeforeLoad).toBeLessThan(budget.homeInitialJsGzipBytes)
  expect(result.lcp).toBeLessThan(budget.lcpMs)
  expect(result.tbt).toBeLessThan(budget.tbtMs)
})

/** Frame intervals, long tasks and page switches, collected in the page from now on. */
async function startPlaybackProbe(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      __probe: { frames: number[]; switches: number[]; items: (string | null)[]; on: boolean }
    }
    const probe = {
      frames: [] as number[],
      switches: [] as number[],
      items: [] as (string | null)[],
      on: true,
    }
    w.__probe = probe
    let last = performance.now()
    const tick = (t: number) => {
      probe.frames.push(t - last)
      last = t
      if (probe.on) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    let item: string | null = null
    const check = () => {
      const now = document.querySelector('[data-story-player]')?.getAttribute('data-item') ?? null
      if (now !== item) {
        probe.switches.push(performance.now())
        probe.items.push(now)
        item = now
      }
    }
    new MutationObserver(check).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-item'],
      childList: true,
    })
  })
}

/** How long the playback probe stays on a page before tapping on (wall clock). */
const DWELL_MS = 2500
/** Switches the probe must see: F5 -> P0 and at least seven between pages. */
const MIN_SWITCHES = 8

test('30 s of stories under 4x CPU: no long task in a page switch', async ({ baseURL }) => {
  test.setTimeout(300_000)
  const browser = await chromium.launch({ args: GPU_ARGS })
  try {
    const { context, page } = await pixel7(browser)
    await page.goto(`${baseURL}/start?step=paste`)
    await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
    await expect(page.locator('[data-step="data"]')).toBeVisible()
    // Let F5 preload the stories' chunk, as a reader would while looking at the data.
    await page.waitForLoadState('networkidle')
    const cdp = await context.newCDPSession(page)
    await throttle(cdp, false)
    await startPlaybackProbe(page)
    const trace = join(evidenceDir('perf'), 'playback-trace.json')
    await browser.startTracing(page, { path: trace, screenshots: false })
    const t0 = await page.evaluate(() => performance.now())
    await page.getByRole('button', { name: c.dataStart.text }).click()
    await expect(player(page)).toBeVisible({ timeout: 15_000 })
    // A reader tapping through: → after DWELL_MS on every page, so the run has a fixed number of
    // switches whatever the machine's frame rate (the story clock advances at most 100 ms per
    // frame, and without a GPU frames take ~175 ms). The first act card is left to end on its
    // own, so the timed auto-advance is measured too.
    const end = Date.now() + budget.playbackSeconds * 1000
    const pressedOn = new Set<string>()
    let item: string | null = null
    let since = Date.now()
    let natural = 0
    while (Date.now() < end) {
      const now = await player(page)
        .getAttribute('data-item', { timeout: 1000 })
        .catch(() => null)
      if (now !== item) {
        if (item && !pressedOn.has(item)) natural += 1
        item = now
        since = Date.now()
      }
      const letItEnd = item?.startsWith('act-') && natural === 0
      if (item && !pressedOn.has(item) && !letItEnd && Date.now() - since >= DWELL_MS) {
        pressedOn.add(item)
        await page.keyboard.press('ArrowRight')
      }
      await page.waitForTimeout(250)
    }
    await browser.stopTracing()
    const data = await page.evaluate(() => {
      const w = window as unknown as {
        __probe: { frames: number[]; switches: number[]; items: (string | null)[]; on: boolean }
        __perf: PerfWindow['__perf']
      }
      w.__probe.on = false
      return { ...w.__probe, longTasks: w.__perf.longTasks }
    })
    const frames = data.frames.slice(1)
    const mean = frames.reduce((a, b) => a + b, 0) / frames.length
    const sorted = [...frames].sort((a, b) => a - b)
    const p95 = sorted[Math.floor(sorted.length * 0.95)]!
    // A switch is the 800 ms after the item changes (the exit and the enter), plus 100 ms before.
    const windows = data.switches.filter((s) => s >= t0).map((s) => [s - 100, s + 800] as const)
    const inSwitch = data.longTasks.filter(
      (l) => l.start >= t0 && windows.some(([a, b]) => l.start < b && l.start + l.duration > a),
    )
    const result = {
      switches: windows.length,
      meanFrameMs: Number(mean.toFixed(2)),
      p95FrameMs: Number(p95.toFixed(2)),
      frames: frames.length,
      longTasks: data.longTasks.filter((l) => l.start >= t0).map((l) => Math.round(l.duration)),
      longTasksInSwitches: inSwitch.map((l) => ({
        at: Math.round(l.start - t0),
        ms: Math.round(l.duration),
      })),
      // Each switch: ms after the tap on "start", and the page it switched to.
      switchTo: data.switches
        .map((s, i) => [Math.round(s - t0), data.items[i]] as const)
        .filter(([at]) => at >= 0),
      autoAdvances: natural,
      gpu: 'SwiftShader (no GPU on this machine): frame times are a CPU worst case',
      trace,
    }
    report('playback', result)
    await context.close()
    expect(result.switches).toBeGreaterThanOrEqual(MIN_SWITCHES)
    expect(natural, 'one page ended on its own').toBeGreaterThanOrEqual(1)
    expect(
      inSwitch.filter((l) => l.duration > budget.transitionLongTaskMs),
      JSON.stringify(result.longTasksInSwitches),
    ).toEqual([])
    if (process.env.PERF_STRICT_FPS === '1')
      expect(mean).toBeLessThanOrEqual(budget.playbackMeanFrameMs)
  } finally {
    await browser.close()
  }
})
