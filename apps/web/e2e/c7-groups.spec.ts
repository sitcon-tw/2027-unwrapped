import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, type Request, type Route, test } from '@playwright/test'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { optinCopy } from '@unwrapped/content/copy/optin'

import { API, E2E_TICKET, GOLDEN, mockWorld } from './c1-mocks'

/*
 * C7 /groups: join and create through the GitHub identity round trip (a pasted string holds no
 * identity ticket, so the page logs in with no scope and comes back), under 10 members
 * (progress) and at 10 (the group card, downloadable). iPhone 15 recordings and screenshots go
 * to <worktree>/evidence/C7/groups-*.
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C7')
const c = optinCopy
const CODE = 'orbit-lavender-42'

test.use({ video: { mode: 'on', size: { width: 390, height: 844 } } })

test.afterEach(async ({ page }, info) => {
  const video = page.video()
  await page.close()
  if (!video || !info.project.name.startsWith('iPhone')) return
  mkdirSync(out, { recursive: true })
  const slug = info.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  await video.saveAs(join(out, `groups-${slug}.webm`))
})

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE',
  'access-control-allow-headers': 'content-type, authorization',
}

async function reply(route: Route, status: number, body?: unknown) {
  if (route.request().method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: CORS })
    return
  }
  await route.fulfill({
    status,
    headers: {
      ...CORS,
      'content-type': status >= 400 ? 'application/problem+json' : 'application/json',
    },
    body: body === undefined ? '' : JSON.stringify(body),
  })
}

const AGGREGATE = {
  code: CODE,
  name: 'SITCON 校友會',
  members: 12,
  personas: [
    { persona: 'HDMI', count: 5 },
    { persona: 'LAFJ', count: 4 },
    { persona: 'HAMI', count: 3 },
  ],
  commits: 9876,
  question_types: [
    { code: 1, count: 7 },
    { code: 2, count: 5 },
  ],
}

const NOT_FOUND = {
  type: 'https://unwrapped.sitcon.org/problems/not-found',
  title: 'Not Found',
  status: 404,
}

interface Backend {
  joins: { body: unknown; auth: string | null }[]
  creates: { body: unknown; auth: string | null }[]
  events: unknown[]
}

/** Group endpoints: `members` after a join decides progress or card. */
async function mockGroups(page: Page, members: number): Promise<Backend> {
  const seen: Backend = { joins: [], creates: [], events: [] }
  const record = (req: Request) => ({
    body: req.postDataJSON() as unknown,
    auth: req.headers().authorization ?? null,
  })
  await page.route(`${API}/v1/groups`, async (route) => {
    if (route.request().method() === 'POST') seen.creates.push(record(route.request()))
    await reply(route, 201, { code: CODE, name: 'SITCON 校友會' })
  })
  await page.route(`${API}/v1/groups/*/members`, async (route) => {
    if (route.request().method() === 'POST') seen.joins.push(record(route.request()))
    await reply(route, 201, { code: CODE, members, delete_token: 'd'.repeat(43) })
  })
  await page.route(`${API}/v1/groups/*`, (route) =>
    members >= 10 ? reply(route, 200, AGGREGATE) : reply(route, 404, NOT_FOUND),
  )
  await page.route(`${API}/v1/events`, async (route) => {
    if (route.request().method() === 'POST') seen.events.push(route.request().postDataJSON())
    await reply(route, 204)
  })
  return seen
}

/** Paste the golden string (year data in memory), then go to /groups inside the app. */
async function withYearData(page: Page) {
  await page.goto('/start?step=paste')
  await page.getByRole('textbox', { name: flowCopy.pasteTitle.text }).fill(GOLDEN.full)
  await expect(page.locator('[data-step="data"]')).toBeVisible()
  await page.evaluate(() => {
    const state: unknown = history.state
    history.pushState(state, '', '/groups')
    dispatchEvent(new PopStateEvent('popstate', { state }))
  })
  await expect(page.locator('main[data-route="groups"]')).toBeVisible()
}

function expectJoinBody(body: unknown) {
  expect(Object.keys(body as object).sort()).toEqual(['commits', 'persona', 'top_question_type'])
  const b = body as { persona: string; commits: number; top_question_type: number | null }
  expect(b.persona).toMatch(/^[HL][DA][MF][IJ]$/)
  expect(Number.isInteger(b.commits)).toBe(true)
}

test('join a group with fewer than 10 members', async ({ page }) => {
  test.setTimeout(120_000)
  await mockWorld(page)
  const seen = await mockGroups(page, 3)
  await withYearData(page)
  await expect(page.getByText(c.groupNeedLogin.text).first()).toBeVisible()
  await expect(page.getByText(c.groupFields.text, { exact: false })).toBeVisible()
  await page.getByRole('textbox', { name: c.groupCodeLabel.text }).fill(CODE)
  await page.getByRole('button', { name: c.groupJoin.text, exact: true }).click()

  // GitHub round trip, then the page stands on its own with the result.
  await expect(page.locator('[data-group-progress="3"]')).toBeVisible({ timeout: 20_000 })
  expect(new URL(page.url()).hash).toBe('')
  expect(new URL(page.url()).pathname).toBe('/groups')
  await expect(page.getByText(c.groupProgress.text.replace('{count}', '3'))).toBeVisible()
  await expect(page.locator('[data-group-code]')).toHaveText(CODE)
  await expect(page.getByRole('button', { name: c.groupShareCode.text })).toBeVisible()
  // The year data is gone after the round trip: a clear way back to the start.
  await expect(page.getByRole('link', { name: flowCopy.homeStart.text })).toBeVisible()
  await page.screenshot({ path: join(out, `groups-waiting-${test.info().project.name}.png`) })

  expect(seen.joins).toHaveLength(1)
  expectJoinBody(seen.joins[0]!.body)
  // The identity ticket, never the GitHub token.
  expect(seen.joins[0]!.auth).toBe(`Ticket ${E2E_TICKET}`)
  // Nothing of it in Web Storage.
  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
  expect(storage).not.toContain('gho_e2e_token')
  expect(storage).not.toContain(E2E_TICKET)
  expect(storage).not.toContain(CODE)
})

test('join a group that has 10 members: card and download', async ({ page }) => {
  test.setTimeout(120_000)
  await mockWorld(page)
  const seen = await mockGroups(page, 12)
  await withYearData(page)
  await page.getByRole('textbox', { name: c.groupCodeLabel.text }).fill(CODE)
  await page.getByRole('button', { name: c.groupJoin.text, exact: true }).click()

  const card = page.locator(`[data-group-card="${CODE}"] img`)
  await expect(card).toBeVisible({ timeout: 30_000 })
  await expect(card).toHaveAttribute(
    'alt',
    cardsCopy.groupKicker.text.replace('{group}', AGGREGATE.name),
  )
  await expect(page.locator('[data-group-progress]')).toHaveCount(0)
  await page.waitForTimeout(800)
  await page.screenshot({ path: join(out, `groups-card-${test.info().project.name}.png`) })

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: cardsCopy.download.text }).click(),
  ])
  expect(download.suggestedFilename()).toBe(`sitcon-2027-unwrapped-group-${CODE}.png`)
  await expect.poll(() => seen.events).toContainEqual({ name: 'card_download', card: 'group' })
})

test('create a group, which joins the creator', async ({ page }) => {
  test.setTimeout(120_000)
  await mockWorld(page)
  const seen = await mockGroups(page, 1)
  await withYearData(page)
  await page.getByRole('button', { name: c.groupCreate.text }).click()
  await page.getByRole('textbox', { name: c.groupNameLabel.text }).fill('SITCON 校友會')
  await page.getByRole('button', { name: c.groupCreate.text }).click()

  await expect(page.locator('[data-group-progress="1"]')).toBeVisible({ timeout: 20_000 })
  expect(new URL(page.url()).hash).toBe('')
  expect(seen.creates).toEqual([{ body: { name: 'SITCON 校友會' }, auth: `Ticket ${E2E_TICKET}` }])
  expect(seen.joins).toHaveLength(1)
  expectJoinBody(seen.joins[0]!.body)
})

test('without year data: look a code up; under 10 it is not found', async ({ page }) => {
  await mockWorld(page)
  const seen = await mockGroups(page, 3)
  await page.goto(`/groups?code=${CODE}`)
  await expect(page.getByRole('textbox', { name: c.groupCodeLabel.text })).toHaveValue(CODE)
  await expect(page.getByRole('link', { name: flowCopy.homeStart.text })).toBeVisible()
  await page.getByRole('button', { name: c.groupJoin.text, exact: true }).click()
  await expect(page.getByText(c.groupNotFound.text)).toBeVisible()
  expect(seen.joins).toHaveLength(0)
  await page.screenshot({ path: join(out, `groups-not-found-${test.info().project.name}.png`) })
})

test('a hand-made hash is scrubbed and ignored', async ({ page }) => {
  await mockWorld(page)
  const seen = await mockGroups(page, 3)
  await page.goto(`/groups#join=${CODE}&p=XXXX&c=1&q=`)
  await expect(page.locator('main[data-route="groups"]')).toBeVisible()
  await expect.poll(() => new URL(page.url()).hash).toBe('')
  await expect(page.locator('[data-group-forms]')).toBeVisible()
  expect(seen.joins).toHaveLength(0)
})
