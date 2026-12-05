import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { API, mockWorld } from './c1-mocks'

/*
 * C7 GTM rules (after T1): GTM may load only on / and /privacy, and only when config.json opts
 * in with gtmId. Every other route never requests it and keeps an empty dataLayer. Counted
 * events go to our own POST /v1/events with {name, card} from the allowlist only.
 * A per-route report is written to <worktree>/evidence/C7/gtm-<project>.json.
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C7')

const ROUTES = [
  '/',
  '/start',
  '/auth/github',
  '/settings',
  '/story',
  '/quiz',
  '/cards',
  '/me',
  '/wall',
  '/admin/questions',
  '/groups',
  '/privacy',
] as const
const GTM_PATHS = new Set(['/', '/privacy'])
const EVENT_NAMES = new Set(['landing', 'share_click', 'card_download', 'cta_click'])

interface Seen {
  gtm: string[]
  events: unknown[]
}

async function setup(page: Page, gtmId: string | null): Promise<Seen> {
  await mockWorld(page)
  const seen: Seen = { gtm: [], events: [] }
  // Override config.json (registered after mockWorld, so it wins).
  await page.route('**/config.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ apiBase: API, allowedBackends: [API], ...(gtmId ? { gtmId } : {}) }),
    }),
  )
  await page.route('https://www.googletagmanager.com/**', async (route) => {
    seen.gtm.push(route.request().url())
    await route.fulfill({ contentType: 'application/javascript', body: '' })
  })
  await page.route(`${API}/v1/questions/**`, (route) =>
    route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } }),
  )
  await page.route(`${API}/v1/events`, async (route) => {
    if (route.request().method() === 'POST') {
      seen.events.push(JSON.parse(route.request().postData() ?? 'null'))
    }
    await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
  })
  return seen
}

const dataLayer = (page: Page) =>
  page.evaluate(() => (window as unknown as { dataLayer?: unknown[] }).dataLayer ?? [])

/** Only GTM's own start entry and our page_view, nothing else. */
function expectAllowlisted(entries: unknown[]) {
  for (const e of entries) {
    const keys = Object.keys(e as object).sort()
    const ok =
      (keys.join() === 'event' && (e as { event: string }).event === 'page_view') ||
      (keys.join() === 'event,gtm.start' && (e as { event: string }).event === 'gtm.js')
    expect(ok, JSON.stringify(e)).toBe(true)
  }
}

function expectEventsAllowlisted(events: unknown[]) {
  for (const e of events) {
    const body = e as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['card', 'name'])
    expect(EVENT_NAMES.has(body.name as string)).toBe(true)
    expect(body.card).toMatch(/^[a-z0-9-]{1,40}$/)
  }
}

for (const gtmId of [null, 'GTM-TEST42'] as const) {
  test(`every route, ${gtmId ? 'GTM opted in' : 'default config'}`, async ({ page }, info) => {
    test.setTimeout(180_000)
    const report: Record<string, unknown> = {}
    for (const path of ROUTES) {
      // A fresh page per route: GTM, once loaded, stays in a document.
      const fresh = await page.context().newPage()
      const seen = await setup(fresh, gtmId)
      await fresh.goto(path)
      await fresh.waitForLoadState('networkidle')
      await fresh.waitForTimeout(500)
      const final = new URL(fresh.url()).pathname
      const layer = await dataLayer(fresh)
      report[path] = { final, gtmRequests: seen.gtm.length, dataLayer: layer, events: seen.events }

      expectAllowlisted(layer)
      expectEventsAllowlisted(seen.events)
      if (gtmId && GTM_PATHS.has(final)) {
        expect(seen.gtm, path).toHaveLength(1)
        expect(seen.gtm[0]).toContain(`id=${gtmId}`)
        expect(layer, path).toContainEqual({ event: 'page_view' })
      } else {
        expect(seen.gtm, path).toEqual([])
        expect(layer, path).toEqual([])
      }
      await fresh.close()
    }
    mkdirSync(out, { recursive: true })
    writeFileSync(
      join(
        out,
        `gtm-${gtmId ? 'opt-in' : 'default'}-${info.project.name.replace(/\s+/g, '-')}.json`,
      ),
      `${JSON.stringify(report, null, 2)}\n`,
    )
  })
}

test('leaving / after GTM loaded is a full page load with an empty dataLayer', async ({ page }) => {
  const seen = await setup(page, 'GTM-TEST42')
  await page.goto('/?utm_content=card-c')
  await expect.poll(() => seen.gtm.length).toBe(1)
  expect(await dataLayer(page)).toContainEqual({ event: 'page_view' })
  await page.evaluate(() => Object.assign(window, { __sameDocument: true }))

  await page.getByRole('button', { name: flowCopy.homeStart.text }).click()
  await expect(page).toHaveURL(/\/start/, { timeout: 10_000 })
  await expect(page.locator('main[data-route="start"]')).toBeVisible()
  // A new document: the marker is gone, GTM is not here, and the dataLayer is empty.
  expect(await page.evaluate(() => '__sameDocument' in window)).toBe(false)
  expect(await dataLayer(page)).toEqual([])
  expect(seen.gtm).toHaveLength(1)
  // The landing count went to our own counter, with the utm_content as its card.
  await expect.poll(() => seen.events).toContainEqual({ name: 'landing', card: 'card-c' })
  expectEventsAllowlisted(seen.events)
})
