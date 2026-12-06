// C1 e2e: a mocked backend (https://api.test), GitHub OAuth and GitHub's APIs, and the golden
// SC42 strings. Nothing here reaches the network.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page, Route } from '@playwright/test'

const root = join(import.meta.dirname, '..', '..', '..')
const vector = (name: string) =>
  (
    JSON.parse(readFileSync(join(root, 'packages/codec/test/vectors', `${name}.json`), 'utf8')) as {
      string: string
    }
  ).string

export const GOLDEN = {
  full: vector('full'),
  noAgent: vector('no-agent'),
  noGithub: vector('no-github'),
}

const recorded = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'src/auth/fixtures/github-recorded.json'), 'utf8'),
) as { graphqlSnapshot: unknown; graphqlFollowUp: unknown }
const recordedCommits = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'src/auth/fixtures/github-commits.json'), 'utf8'),
) as { graphqlRepos: unknown; graphqlCommits: unknown }

export const API = 'https://api.test'
/** The identity ticket every mocked token exchange returns (shape only; nothing checks it). */
export const E2E_TICKET = `${'p'.repeat(55)}.${'s'.repeat(43)}`
export const SELF_HOSTED = 'https://self.example'

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE',
  'access-control-allow-headers': 'content-type, authorization',
}

async function reply(route: Route, body: unknown, status = 200) {
  if (route.request().method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: CORS })
    return
  }
  await route.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
    body: status === 204 ? '' : JSON.stringify(body),
  })
}

const META = {
  version: '1.0.0',
  features: { cards: true, twins: true, groups: true, questions: true, github: true },
  github_client_id: 'Iv1.testclient',
  purge_after: '2027-03-13T23:59:59+08:00',
}

export interface MockOptions {
  /** Answer GitHub's authorize page with an error instead of a code. */
  oauthDenied?: boolean
}

/** Mock config.json, the backends, GitHub OAuth and GitHub's APIs for this page. */
export async function mockWorld(page: Page, opts: MockOptions = {}) {
  await page.route('**/config.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ apiBase: API, allowedBackends: [API] }),
    }),
  )
  for (const base of [API, SELF_HOSTED]) {
    await page.route(`${base}/v1/meta`, (route) =>
      reply(route, { ...META, github_client_id: base === API ? META.github_client_id : null }),
    )
    await page.route(`${base}/v1/events`, (route) => reply(route, null, 204))
    await page.route(`${base}/v1/github/token`, (route) =>
      reply(route, {
        access_token: 'gho_e2e_token',
        token_type: 'bearer',
        scope: 'read:user,repo',
        identity_ticket: E2E_TICKET,
        identity_ticket_expires_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
      }),
    )
    await page.route(`${base}/v1/github/revoke`, (route) => reply(route, null, 204))
  }
  await page.route('https://github.com/login/oauth/authorize**', async (route) => {
    const url = new URL(route.request().url())
    const back = new URL(url.searchParams.get('redirect_uri')!)
    if (opts.oauthDenied) back.searchParams.set('error', 'access_denied')
    else back.searchParams.set('code', 'e2e-code')
    back.searchParams.set('state', url.searchParams.get('state')!)
    // Playwright cannot fulfill a 3xx; an immediate refresh is the same round trip.
    await route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><meta http-equiv="refresh" content="0;url=${back.href}">`,
    })
  })
  await page.route('https://api.github.com/graphql', async (route) => {
    const body = route.request().postData() ?? ''
    await reply(
      route,
      body.includes('UnwrappedSnapshot')
        ? recorded.graphqlSnapshot
        : body.includes('UnwrappedRepos')
          ? recordedCommits.graphqlRepos
          : body.includes('UnwrappedCommits')
            ? recordedCommits.graphqlCommits
            : recorded.graphqlFollowUp,
    )
  })
}
