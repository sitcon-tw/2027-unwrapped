import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page, Route } from '@playwright/test'

import { API, mockWorld } from '../c1-mocks'

/*
 * The U2b username lookup and its meta flag, mocked for the entry-flow specs (u2-flow, the
 * legibility audit): answering (octo-cat is found, anyone else is 404), busy (503) or switched
 * off. Registered after mockWorld, so these routes win.
 */

const fixture = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', '..', 'packages/model/fixtures/full/github.json'),
    'utf8',
  ),
) as Record<string, unknown>
export const SNAPSHOT = { ...fixture, login: 'octo-cat', name: 'Octo Cat', emails: [] }
export const CONTRIBUTIONS = new Intl.NumberFormat('zh-TW').format(
  fixture.totalContributions as number,
)

const META = {
  version: '1.0.0',
  features: {
    cards: true,
    twins: true,
    groups: true,
    questions: true,
    github: true,
    githubLookup: true,
  },
  github_client_id: 'Iv1.testclient',
  purge_after: '2027-03-13T23:59:59+08:00',
}

const CORS = { 'access-control-allow-origin': '*' }
const AVATAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56"><rect width="56" height="56" fill="#5b7cfa"/><circle cx="28" cy="22" r="10" fill="#f4ecd8"/><rect x="12" y="36" width="32" height="14" rx="7" fill="#f4ecd8"/></svg>`

export type LookupMode = 'ok' | 'unavailable' | 'off'

/** The shared world, plus the username lookup: answering, busy (503), or switched off. */
export async function mockLookup(page: Page, mode: LookupMode) {
  await mockWorld(page)
  await page.route(`${API}/v1/meta`, (route) =>
    route.fulfill({
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify(
        mode === 'off' ? { ...META, features: { ...META.features, githubLookup: false } } : META,
      ),
    }),
  )
  await page.route(`${API}/v1/github/users/**`, (route: Route) => {
    const login = new URL(route.request().url()).pathname.split('/')[4] ?? ''
    if (mode === 'unavailable') {
      return route.fulfill({
        status: 503,
        headers: { ...CORS, 'content-type': 'application/problem+json', 'retry-after': '60' },
        body: JSON.stringify({ type: 'about:blank', title: 'Unavailable', status: 503 }),
      })
    }
    if (login.toLowerCase() !== 'octo-cat') {
      return route.fulfill({
        status: 404,
        headers: { ...CORS, 'content-type': 'application/problem+json' },
        body: JSON.stringify({ type: 'about:blank', title: 'Not Found', status: 404 }),
      })
    }
    return route.fulfill({
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify(SNAPSHOT),
    })
  })
  await page.route('https://avatars.githubusercontent.com/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: AVATAR }),
  )
}
