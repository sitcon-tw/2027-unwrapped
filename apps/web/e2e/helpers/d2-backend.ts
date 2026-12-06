// D2: one mocked backend for the whole-app suites (https://api.test). GitHub OAuth and GitHub's
// APIs come from C1's mocks, the username lookup (octo-cat) from helpers/lookup.ts.
// Nothing here reaches the network.
import type { BrowserContext, Page, Route } from '@playwright/test'

import { API } from '../c1-mocks'
import { mockLookup } from './lookup'

export { API, GOLDEN } from '../c1-mocks'

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE',
  'access-control-allow-headers': 'content-type, authorization',
}

export interface Backend {
  /** Every request the app made to the backend, as `METHOD /path`. */
  calls: string[]
  /** Bodies of POST /v1/events. */
  events: unknown[]
  /** Bodies of POST /v1/questions. */
  questions: unknown[]
  /** Cards uploaded and not yet deleted, by id. */
  cards: Map<string, { token: string; deleted: boolean }>
}

/**
 * Cards, twins, questions, groups and events on top of C1's OAuth and GitHub mocks and the
 * username lookup.
 * Call before the first navigation.
 */
export async function mockBackend(page: Page): Promise<Backend> {
  const backend: Backend = { calls: [], events: [], questions: [], cards: new Map() }
  await mockLookup(page, 'ok')
  let n = 0
  const handle = async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const p = url.pathname
    const send = (status: number, body?: unknown, type = 'application/json') =>
      route.fulfill({
        status,
        headers: { ...CORS, 'content-type': type },
        body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
      })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    backend.calls.push(`${req.method()} ${p}`)
    if (p === '/v1/events') {
      backend.events.push(req.postDataJSON())
      return send(204)
    }
    if (p === '/v1/cards' && req.method() === 'POST') {
      n += 1
      const id = `d2Card${n}AbCdEfGh`
      const token = `${'T'.repeat(37)}d2tok${n}`
      backend.cards.set(id, { token, deleted: false })
      return send(201, {
        id,
        delete_token: token,
        readme_url: `${API}/v1/cards/${id}/readme.svg`,
        og_url: `${API}/v1/cards/${id}/og.png`,
        share_url: `${API}/s/${id}`,
      })
    }
    const card = /^\/v1\/cards\/([\w-]+)$/.exec(p)
    if (card && req.method() === 'DELETE') {
      const c = backend.cards.get(card[1]!)
      if (!c) return send(404, { type: 'about:blank', title: 'Not Found', status: 404 })
      if (req.headers().authorization !== `Bearer ${c.token}`)
        return send(401, { type: 'about:blank', title: 'Unauthorized', status: 401 })
      c.deleted = true
      return send(204)
    }
    const share = /^\/s\/([\w-]+)$/.exec(p)
    if (share) {
      const c = backend.cards.get(share[1]!)
      if (!c) return send(404, '<!doctype html>', 'text/html')
      return send(c.deleted ? 410 : 200, '<!doctype html><title>card</title>', 'text/html')
    }
    if (p === '/v1/twins' && req.method() === 'POST')
      return send(201, {
        id: 'd2TwinAbCdEf12',
        delete_token: 'w'.repeat(43),
        status: 'waiting',
        match: null,
      })
    if (/^\/v1\/twins\/[\w-]+$/.test(p)) {
      if (req.method() === 'DELETE') return send(204)
      return send(200, {
        status: 'matched',
        match: { city: 'KHH', gift_command: 7, similarity: 912 },
      })
    }
    if (p === '/v1/questions' && req.method() === 'POST') {
      backend.questions.push(req.postDataJSON())
      return send(201, { id: 'd2QuestionAbCdEf', delete_token: 'q'.repeat(43) })
    }
    if (/^\/v1\/questions\/[\w-]+$/.test(p) && req.method() === 'DELETE') return send(204)
    return send(404, { type: 'about:blank', title: 'Not Found', status: 404 })
  }
  // Registered after mockLookup: Playwright tries the newest route first, so meta, token, revoke
  // and the lookup fall through to its handlers and C1's.
  await page.route(`${API}/**`, async (route) => {
    const p = new URL(route.request().url()).pathname
    if (['/v1/meta', '/v1/github/token', '/v1/github/revoke'].includes(p)) return route.fallback()
    if (p.startsWith('/v1/github/users/')) return route.fallback()
    return handle(route)
  })
  return backend
}

/** Every Web Storage write from the first script of every page (privacy checks). */
export async function recordStorage(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const log: string[] = []
    ;(window as unknown as { __storageWrites: string[] }).__storageWrites = log
    const set = Object.getOwnPropertyDescriptor(Storage.prototype, 'setItem')!.value as (
      this: Storage,
      k: string,
      v: string,
    ) => void
    Storage.prototype.setItem = function (this: Storage, k: string, v: string) {
      log.push(`${k}=${v}`)
      set.call(this, k, v)
    }
  })
}

/** Storage writes so far plus everything in local and session storage now. */
export function storageDump(page: Page): Promise<string> {
  return page.evaluate(() => {
    const out = [...((window as unknown as { __storageWrites?: string[] }).__storageWrites ?? [])]
    for (const s of [localStorage, sessionStorage]) {
      for (let i = 0; i < s.length; i++) out.push(`${s.key(i)}=${s.getItem(s.key(i)!)}`)
    }
    return out.join('\n')
  })
}
