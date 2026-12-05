// C6b: README card / link preview opt-in on /cards and deletion on /me.
//
// Runs twice: against a mocked backend, and against the real API when C6B_REAL_API is set
// (e.g. http://localhost:18080, started with PUBLIC_BASE_URL=https://api.test). In both modes
// the app talks to https://api.test; in real mode every request is forwarded to the real API
// unchanged, so CORS, validation, delete and the 410 tombstone are the server's own.
//
// Proves: upload sends only the listed fields (verdict off by default), copy works, delete from
// the /me list and from a `#del=` link (after a reload), /s/:id answers 410 afterwards, and no
// delete token is ever written to localStorage or sessionStorage.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { type BrowserContext, expect, type Page, type Route, test } from '@playwright/test'

const API = 'https://api.test'
const REAL = process.env.C6B_REAL_API ?? null
const EVIDENCE = join(import.meta.dirname, '../../../evidence/C6b')

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE',
  'access-control-allow-headers': 'content-type, authorization',
}

const META = {
  version: '1.0.0',
  features: { cards: true, twins: true, groups: true, questions: true, github: false },
  github_client_id: null,
  purge_after: '2027-03-13T23:59:59+08:00',
}

interface MockCard {
  token: string
  deleted: boolean
  body: Record<string, unknown>
}

/** A tiny stand-in for B6a: create, delete with the bearer token, /s/:id 200 then 410. */
function mockApi() {
  const cards = new Map<string, MockCard>()
  let n = 0
  const handle = async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const send = (status: number, body?: unknown, type = 'application/json') =>
      route.fulfill({
        status,
        headers: { ...CORS, 'content-type': type },
        body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
      })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const p = url.pathname
    if (p === '/v1/meta') return send(200, META)
    if (p === '/v1/events') return send(204)
    if (p === '/v1/cards' && req.method() === 'POST') {
      n += 1
      const id = `mockCard${n}AbCdEf`
      const token = `${'T'.repeat(36)}canary${n}`
      cards.set(id, { token, deleted: false, body: req.postDataJSON() as Record<string, unknown> })
      return send(201, {
        id,
        delete_token: token,
        readme_url: `${API}/v1/cards/${id}/readme.svg`,
        og_url: `${API}/v1/cards/${id}/og.png`,
        share_url: `${API}/s/${id}`,
      })
    }
    const del = /^\/v1\/(cards|questions|twins)\/([\w-]+)$/.exec(p)
    if (del && req.method() === 'DELETE') {
      const card = del[1] === 'cards' ? cards.get(del[2]!) : undefined
      if (!card) return send(404, { type: 'about:blank', title: 'Not Found', status: 404 })
      if (req.headers().authorization !== `Bearer ${card.token}`)
        return send(401, { type: 'about:blank', title: 'Unauthorized', status: 401 })
      card.deleted = true
      return send(204)
    }
    const share = /^\/s\/([\w-]+)$/.exec(p)
    if (share) {
      const card = cards.get(share[1]!)
      if (!card) return send(404, '<!doctype html>', 'text/html')
      return send(card.deleted ? 410 : 200, '<!doctype html><title>card</title>', 'text/html')
    }
    return send(404, { type: 'about:blank', title: 'Not Found', status: 404 })
  }
  return { cards, handle }
}

/** Forward https://api.test/* to the real API, as is. */
async function forward(route: Route) {
  const url = new URL(route.request().url())
  const response = await route.fetch({ url: `${REAL}${url.pathname}${url.search}` })
  await route.fulfill({ response })
}

async function wire(context: BrowserContext) {
  await context.route('**/config.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ apiBase: API, allowedBackends: [API] }),
    }),
  )
  const mock = mockApi()
  await context.route(`${API}/**`, REAL ? forward : mock.handle)
  // Every Web Storage write, from the very first script of every page.
  await context.addInitScript(() => {
    const log: string[] = []
    ;(window as unknown as { __storageWrites: string[] }).__storageWrites = log
    const proto = Storage.prototype
    const set = Object.getOwnPropertyDescriptor(proto, 'setItem')!.value as (
      this: Storage,
      k: string,
      v: string,
    ) => void
    proto.setItem = function (this: Storage, k: string, v: string) {
      log.push(`${k}=${v}`)
      set.call(this, k, v)
    }
  })
  return mock
}

/** Storage writes so far plus everything now in local and session storage. */
async function storageDump(page: Page): Promise<string> {
  return page.evaluate(() => {
    const out = [...((window as unknown as { __storageWrites?: string[] }).__storageWrites ?? [])]
    for (const s of [localStorage, sessionStorage]) {
      for (let i = 0; i < s.length; i++) out.push(`${s.key(i)}=${s.getItem(s.key(i)!)}`)
    }
    return out.join('\n')
  })
}

/** In-app navigation (keeps the in-memory upload list), like following a router link. */
async function goInApp(page: Page, path: string) {
  await page.evaluate((to) => {
    history.pushState({}, '', to)
    dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

async function shot(page: Page, name: string, project: string) {
  mkdirSync(EVIDENCE, { recursive: true })
  await page.screenshot({
    path: join(EVIDENCE, `${REAL ? 'real' : 'mock'}-${name}-${project}.png`),
  })
}

interface Uploaded {
  id: string
  token: string
  deleteLink: string
  shareUrl: string
  markdown: string
}

async function upload(page: Page, project: string, first: boolean): Promise<Uploaded> {
  const optin = page.getByTestId('readme-optin')
  await expect(optin).toBeVisible()
  await page.getByTestId('readme-toggle').click()
  const fields = page.getByTestId('readme-fields')
  await expect(fields).toHaveText('會上傳：類型代碼、名人名字')
  await expect(page.getByTestId('readme-values').locator('li')).not.toHaveCount(0)
  const verdict = page.getByTestId('readme-verdict')
  if ((await verdict.count()) > 0) await expect(verdict).not.toBeChecked()
  await optin.scrollIntoViewIfNeeded()
  if (first) await shot(page, '1-optin-open', project)

  const posted = page.waitForRequest((r) => r.url() === `${API}/v1/cards` && r.method() === 'POST')
  await page.getByTestId('readme-agree').click()
  const body = (await posted).postDataJSON() as Record<string, unknown>
  // Only the listed fields: type code and celebrity (by id), plus the routing tags.
  const allowed = ['card_kind', 'celebrity_id', 'persona', 'persona_basis', 'utm_content']
  expect(Object.keys(body).filter((k) => !allowed.includes(k))).toEqual([])
  expect(body).toHaveProperty('persona')
  expect(body).not.toHaveProperty('verdict')
  expect(body).not.toHaveProperty('display_name')

  const deleteLink = (await page.getByTestId('readme-delete-link-value').textContent())!
  const shareUrl = (await page.getByTestId('readme-short-link-value').textContent())!
  const markdown = (await page.getByTestId('readme-markdown-value').textContent())!
  const m = /#del=([\w-]+)\.([\w-]{43})$/.exec(deleteLink)
  expect(m).not.toBeNull()
  expect(new URL(deleteLink).pathname).toBe('/me')
  expect(shareUrl).toBe(`${API}/s/${m![1]}`)
  expect(markdown).toContain(`${API}/v1/cards/${m![1]}/readme.svg`)
  expect(markdown).toContain('utm_source=unwrapped&utm_medium=readme&utm_content=card-readme')

  await page.getByTestId('readme-markdown').getByRole('button').click()
  await expect(page.getByText('已複製').first()).toBeVisible()
  if (first) {
    await page.getByTestId('readme-delete-link').scrollIntoViewIfNeeded()
    await shot(page, '2-uploaded', project)
  }
  return { id: m![1]!, token: m![2]!, deleteLink, shareUrl, markdown }
}

async function shareStatus(context: BrowserContext, url: string): Promise<number> {
  const p = await context.newPage()
  const res = await p.goto(url, { waitUntil: 'commit' })
  const status = res?.status() ?? 0
  await p.close()
  return status
}

test.describe(`C6b opt-in (${REAL ? 'real' : 'mock'} backend)`, () => {
  test('upload, copy, delete from /me and from a delete link; /s/:id is 410 after', async ({
    page,
    context,
  }, info) => {
    test.setTimeout(180_000)
    const project = info.project.name.toLowerCase().replace(/\s+/g, '-')
    if (info.project.name.includes('Pixel')) {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    }
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await wire(context)

    await page.goto('/cards?fixture=full')
    await expect(page.getByTestId('readme-optin')).toBeVisible()
    await shot(page, '0-cards', project)

    // 1) Upload, then delete it from the /me list in the same page lifetime.
    const a = await upload(page, project, true)
    expect(await shareStatus(context, a.shareUrl)).toBe(200)

    await goInApp(page, '/me')
    await expect(page.getByTestId('me-item')).toHaveCount(1)
    await expect(page.getByTestId('me-keep-hint')).toHaveText('只顯示這一次，請自己存好')
    await expect(page.getByTestId('me-item')).toContainText('README 卡與連結預覽')
    await expect(page.getByTestId('me-item')).toContainText('保留到你刪除為止')
    await shot(page, '3-me-list', project)
    await page.getByTestId('me-delete').click()
    await expect(page.getByText('刪掉就找不回來了')).toBeVisible()
    await shot(page, '4-me-confirm', project)
    await page.getByTestId('me-confirm-delete').click()
    await expect(page.getByText('已刪除').last()).toBeVisible()
    await expect(page.getByTestId('me-empty')).toBeVisible()
    await shot(page, '5-me-deleted', project)
    expect(await shareStatus(context, a.shareUrl)).toBe(410)

    // 2) Upload again, then "reload" and delete with the kept link alone.
    await goInApp(page, '/cards?fixture=full')
    const b = await upload(page, project, false)
    const writes = await storageDump(page)
    expect(writes).not.toContain(a.token)
    expect(writes).not.toContain(b.token)

    await page.goto(b.deleteLink)
    await expect(page.getByText('刪掉就找不回來了')).toBeVisible()
    // The token left the address bar as soon as the page read it.
    expect(page.url()).not.toContain(b.token)
    await expect(page.getByTestId('me-empty')).toBeVisible()
    await shot(page, '6-link-confirm', project)
    await page.getByTestId('me-confirm-delete').click()
    await expect(page.getByText('已刪除').last()).toBeVisible()
    await shot(page, '7-link-deleted', project)
    expect(await shareStatus(context, b.shareUrl)).toBe(410)

    // 3) The same link again: deleting is idempotent, still a clear result.
    await page.goto(b.deleteLink)
    await page.getByTestId('me-confirm-delete').click()
    await expect(page.getByText('已刪除').last()).toBeVisible()

    const finalWrites = await storageDump(page)
    for (const t of [a.token, b.token]) expect(finalWrites).not.toContain(t)
    expect(errors).toEqual([])
  })
})
