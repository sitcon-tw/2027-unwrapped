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
export const SNAPSHOT = { ...fixture, login: 'octo-cat', name: 'Octo Cat' }
export const CONTRIBUTIONS = new Intl.NumberFormat('zh-TW').format(
  fixture.totalContributions as number,
)

const META = {
  version: '1.0.0',
  features: {
    cards: true,
    twins: true,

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

/** A public repo and its commits, as GET /v1/github/users/{login}/commits answers. */
export interface PublicCommitsMock {
  repos: unknown[]
  commits: unknown[][]
}

/** No public commits: the year falls back to the golden payloads' local git (role expectations). */
const NO_PUBLIC_COMMITS: PublicCommitsMock = { repos: [], commits: [] }

/** One public repo with three commits of 2026, for the public path's own checks. */
export const SOME_PUBLIC_COMMITS: PublicCommitsMock = {
  repos: [
    {
      id: 'R_kgDOpublic1',
      nameWithOwner: 'octo-cat/hello-orbit',
      isPrivate: false,
      createdAt: '2025-03-01T00:00:00Z',
      languages: { edges: [{ size: 4200, node: { name: 'TypeScript' } }] },
    },
  ],
  commits: [
    ['2026-02-03T01:42:00+08:00', '2026-05-04T23:10:00+08:00', '2026-11-30T14:00:00+08:00'].map(
      (date, i) => ({
        oid: `${'a'.repeat(39)}${i}`,
        author: { date },
        additions: 42 * (i + 1),
        deletions: 7,
        messageHeadline: `feat: step ${i + 1}`,
        parents: { totalCount: 1 },
      }),
    ),
  ],
}

/**
 * The shared world, plus the username lookup: answering, busy (503), or switched off. Answering,
 * octo-cat's public commits are `publicCommits` (none by default).
 */
export async function mockLookup(
  page: Page,
  mode: LookupMode,
  { publicCommits = NO_PUBLIC_COMMITS }: { publicCommits?: PublicCommitsMock } = {},
) {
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
    const url = new URL(route.request().url())
    if (url.pathname.split('/')[5] === 'commits') {
      return route.fulfill({
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify({
          login: 'octo-cat',
          year: Number(url.searchParams.get('year') ?? 2026),
          ...publicCommits,
          truncated: false,
          fetchedAt: '2026-12-07T00:00:00Z',
        }),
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
