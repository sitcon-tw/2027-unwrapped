import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { type Browser, expect, type Page, test } from '@playwright/test'

import { GOLDEN, mockWorld } from './c1-mocks'
import { analyse, capture, type Measured, readBoxes, TEXTURE_MAX } from './helpers/legibility'
import { mockLookup } from './helpers/lookup'
import { forceReducedMotion } from './helpers/reduced-motion'

/*
 * U1a legibility audit (docs/design/legibility.md). For every entry-flow page, size and scroll
 * position: each visible text line needs a worst-case local contrast of 4.5:1 (3:1 large) against
 * the background rendered under it, a calm background (texture), and each control boundary 3:1.
 *
 *   PW_PORT=4390 scripts/heavy.sh pnpm --filter web exec playwright test legibility \
 *     --project="Pixel 7" --workers=1
 *
 * LEGIBILITY_BEFORE=1 with a server of the old build on PW_PORT records the "before" side
 * (screenshots and numbers, no assertions). Output: <worktree>/evidence/U1a/.
 */

const BEFORE = process.env.LEGIBILITY_BEFORE === '1'
/** A quick look while tuning: normal mode, 393×852 and 1440×900, the sheet's pages only. */
const QUICK = process.env.LEGIBILITY_QUICK === '1'
/** Evidence folder under <worktree>/evidence/ (U2a audits its steps into its own). */
const out = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'evidence',
  ...(process.env.LEGIBILITY_EVIDENCE ?? 'U1a').split('/'),
)
const side = BEFORE ? 'before' : 'after'

interface Size {
  width: number
  height: number
  phone: boolean
}
const SIZES: Size[] = [
  { width: 375, height: 812, phone: true },
  { width: 393, height: 852, phone: true },
  { width: 430, height: 932, phone: true },
  { width: 1440, height: 900, phone: false },
]
const SMALL_SET = [SIZES[1]!, SIZES[3]!]

interface State {
  name: string
  open: (page: Page) => Promise<void>
}

/**
 * Open a URL and audit whatever it shows: the entry steps are being rebuilt (U2a), so a URL that
 * now lands on another step is audited as that step, not failed. The step is in the report.
 */
const goto = (path: string) => async (page: Page) => {
  await page.goto(path)
  await expect(page.locator('main[data-route]')).toBeVisible()
}

/** The username step with the lookup mocked (U2a), and a login typed in. */
const github =
  (login: string, shown: string) =>
  async (page: Page): Promise<void> => {
    await mockLookup(page, 'ok')
    await goto('/start?step=github')(page)
    if (!login) return
    await page.locator('[data-github-login]').fill(login)
    await expect(page.locator(shown)).toBeVisible({ timeout: 10_000 })
  }

const STATES: State[] = [
  { name: 'home', open: goto('/') },
  { name: 'github', open: github('', '') },
  { name: 'github-confirmed', open: github('octo-cat', '[data-confirm-card]') },
  { name: 'github-not-found', open: github('nobody-here', '[data-lookup="not-found"]') },
  { name: 'prompt', open: goto('/start?step=prompt') },
  {
    name: 'prompt-options',
    open: async (page) => {
      await goto('/start?step=prompt')(page)
      await page.locator('[data-options-toggle]').click()
      await expect(page.locator('[data-module="shell"]')).toBeVisible()
    },
  },
  { name: 'prompt-no-agent', open: goto('/start?mode=no-agent&step=prompt') },
  { name: 'paste', open: goto('/start?step=paste') },
  {
    name: 'data',
    open: async (page) => {
      await goto('/start?step=paste')(page)
      await page.locator('textarea').first().fill(GOLDEN.full)
      await expect(page.locator('[data-step="data"]')).toBeVisible({ timeout: 10_000 })
    },
  },
  { name: 'auth', open: goto('/auth/github?code=x&state=forged') },
  { name: 'settings', open: goto('/settings') },
  { name: 'me', open: goto('/me') },
]

type Mode = 'normal' | 'reduced' | 'no-webgl2'
const MODES: Mode[] = BEFORE || QUICK ? ['normal'] : ['normal', 'reduced', 'no-webgl2']

/** States whose before/after screenshots go on the contact sheet (DoD). */
const SHEET = new Set(['home', 'github', 'prompt'])
const SHEET_SIZES = new Set(['393x852', '1440x900'])

interface Row {
  state: string
  /** The step actually shown (data-step), when the page has steps. */
  step: string | null
  mode: Mode
  size: string
  scroll: number
  universe: string | null
  failures: string[]
  measured: Measured
}

async function openPage(browser: Browser, size: Size, mode: Mode) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.phone ? 2 : 1,
    isMobile: size.phone,
    hasTouch: size.phone,
  })
  if (mode === 'reduced') await forceReducedMotion(context)
  const page = await context.newPage()
  if (mode === 'no-webgl2') {
    await page.addInitScript(() => {
      type GetContext = (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown
      const proto = HTMLCanvasElement.prototype as unknown as { getContext: GetContext }
      const orig = proto.getContext
      proto.getContext = function (type, ...rest) {
        return type === 'webgl2' ? null : orig.call(this, type, ...rest)
      }
    })
  }
  await mockWorld(page)
  return { context, page }
}

/** Scroll positions to audit: the top, and for long pages the middle and the end. */
async function scrollStops(page: Page): Promise<number[]> {
  const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
  if (max < 40) return [0]
  return [0, Math.round(max / 2), max]
}

function failuresOf(m: Measured): string[] {
  const f: string[] = []
  for (const t of m.texts) {
    if (t.contrast < t.need) f.push(`text "${t.text}" ${t.contrast} < ${t.need}`)
    if (t.texture > TEXTURE_MAX) f.push(`text "${t.text}" texture ${t.texture} > ${TEXTURE_MAX}`)
  }
  for (const c of m.controls) if (!c.pass) f.push(`control "${c.text}" boundary ${c.contrast} < 3`)
  // Text-on-text only counts where the ActionBar is in use; the inline bars U1b still has are
  // listed in the report (coordinator, 2026-12-05).
  for (const c of m.collisions) if (c.inBar) f.push(`collision "${c.a}" × "${c.b}"`)
  return f
}

const rows: Row[] = []

test.describe.configure({ mode: 'default' })
test.setTimeout(900_000)

for (const mode of MODES) {
  for (const state of QUICK ? STATES.filter((s) => SHEET.has(s.name)) : STATES) {
    test(`${side} ${mode} ${state.name}`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'Pixel 7', 'measured on Chromium (real WebGL2), once')
      mkdirSync(join(out, side), { recursive: true })
      const sizes = mode === 'normal' && !QUICK ? SIZES : SMALL_SET
      const failures: string[] = []
      for (const size of sizes) {
        const { context, page } = await openPage(browser, size, mode)
        try {
          await state.open(page)
          await page.evaluate(() => document.fonts.ready)
          // Enters (≈1 s), the scene tween (0.9 s) and the quiet zones' fade (0.25 s).
          await page.waitForTimeout(2600)
          const universe = await page
            .locator('canvas[data-universe]')
            .getAttribute('data-universe-mode')
          if (!BEFORE) {
            expect(universe, 'universe path').toBe(mode === 'no-webgl2' ? 'canvas2d' : 'webgl2')
          }
          const tag = `${state.name}-${size.width}x${size.height}`
          for (const [i, y] of (await scrollStops(page)).entries()) {
            await page.evaluate((top) => window.scrollTo(0, top), y)
            await page.waitForTimeout(i === 0 ? 150 : 600)
            const boxes = await readBoxes(page)
            const shots = await capture(page)
            const measured = await analyse(page, shots, boxes)
            const rowFailures = failuresOf(measured)
            rows.push({
              state: state.name,
              step: await page
                .locator('[data-step]')
                .first()
                .getAttribute('data-step', { timeout: 500 })
                .catch(() => null),
              mode,
              size: `${size.width}x${size.height}`,
              scroll: y,
              universe,
              failures: rowFailures,
              measured,
            })
            failures.push(...rowFailures.map((f) => `${tag}@${y}: ${f}`))
            const name = `${mode}-${tag}${i ? `-s${i}` : ''}.png`
            writeFileSync(join(out, side, name), Buffer.from(shots.normal, 'base64'))
          }
        } finally {
          await context.close()
        }
      }
      // Parts survive the worker restart Playwright does after a failed test.
      const parts = join(out, 'parts', side)
      mkdirSync(parts, { recursive: true })
      writeFileSync(join(parts, `${mode}-${state.name}.json`), JSON.stringify(rows.splice(0)))
      const all = readdirSync(parts)
        .sort()
        .flatMap((f) => JSON.parse(readFileSync(join(parts, f), 'utf8')) as Row[])
      writeFileSync(
        join(out, BEFORE ? 'legibility-before.json' : 'legibility.json'),
        `${JSON.stringify(summary(all), null, 2)}\n`,
      )
      if (!BEFORE) expect(failures).toEqual([])
    })
  }
}

function summary(all: Row[]) {
  const texts = all.flatMap((r) => r.measured.texts)
  const controls = all.flatMap((r) => r.measured.controls)
  return {
    generated: new Date().toISOString(),
    side,
    thresholds: { body: 4.5, large: 3, boundary: 3, textureMaxLstarStd: TEXTURE_MAX },
    totals: {
      states: all.length,
      textLines: texts.length,
      textFailures: texts.filter((t) => !t.pass).length,
      controls: controls.length,
      controlFailures: controls.filter((c) => !c.pass).length,
      worstText: Math.min(...texts.map((t) => t.contrast / t.need)),
      worstTexture: Math.max(...texts.map((t) => t.texture)),
      barCollisions: all.flatMap((r) => r.measured.collisions.filter((c) => c.inBar)).length,
      inlineBarCollisions: all.flatMap((r) => r.measured.collisions.filter((c) => !c.inBar)),
    },
    rows: all,
  }
}

test('contact sheet: before | after', async ({ page }, info) => {
  test.skip(BEFORE || info.project.name !== 'Pixel 7', 'after the after-run, once')
  const dir = (s: string) => join(out, s)
  if (!existsSync(dir('before'))) test.skip(true, 'no before run recorded')
  const pairs = readdirSync(dir('after'))
    .filter((f) => f.startsWith('normal-') && !f.includes('-s'))
    .filter((f) => {
      const m = f.match(/^normal-(.+)-(\d+x\d+)\.png$/)
      return m && SHEET.has(m[1]!) && SHEET_SIZES.has(m[2]!)
    })
    .filter((f) => existsSync(join(dir('before'), f)))
    .sort()
  const img = (p: string) => `data:image/png;base64,${readFileSync(p).toString('base64')}`
  const cells = pairs
    .map(
      (f) => `<section><h2>${f.replace(/^normal-|\.png$/g, '')}</h2><div class="pair">
        <figure><img src="${img(join(dir('before'), f))}"><figcaption>before (main)</figcaption></figure>
        <figure><img src="${img(join(dir('after'), f))}"><figcaption>after (U1a)</figcaption></figure>
      </div></section>`,
    )
    .join('')
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.setContent(`<!doctype html><style>
    body{margin:0;padding:24px;background:#111;color:#eee;font:14px system-ui}
    section{margin-bottom:32px} h2{font-size:16px;margin:0 0 8px}
    .pair{display:flex;gap:16px;align-items:flex-start}
    figure{margin:0} img{max-width:760px;max-height:820px;display:block;border:1px solid #444}
  </style>${cells}`)
  await page.screenshot({ path: join(out, 'contact-sheet.png'), fullPage: true })
  expect(pairs.length).toBeGreaterThan(0)
})
