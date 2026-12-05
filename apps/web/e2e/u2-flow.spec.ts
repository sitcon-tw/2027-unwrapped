import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import AxeBuilder from '@axe-core/playwright'
import { type Browser, expect, type Page, type Route, test } from '@playwright/test'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { API, GOLDEN, mockWorld } from './c1-mocks'

/*
 * U2a username-first flow: home → your GitHub (mocked lookup, confirm card) → prompt (ready at
 * once; copy; options expand and a toggle) → paste → data, on iPhone 15 and Pixel 7. Then the
 * no-GitHub path and the lookup-unavailable paths. Evidence goes to <worktree>/evidence/U2a/
 * (gitignored).
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'U2a')
const c = flowCopy

const fixture = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'packages/model/fixtures/full/github.json'),
    'utf8',
  ),
) as Record<string, unknown>
const SNAPSHOT = { ...fixture, login: 'octo-cat', name: 'Octo Cat', emails: [] }
const CONTRIBUTIONS = new Intl.NumberFormat('zh-TW').format(fixture.totalContributions as number)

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

type LookupMode = 'ok' | 'unavailable' | 'off'

/** The shared world, plus the username lookup: answering, busy (503), or switched off. */
async function mockLookup(page: Page, mode: LookupMode) {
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

const stepIs = (page: Page, step: string) =>
  expect(page.locator(`[data-step="${step}"]`)).toBeVisible()
const loginField = (page: Page) => page.locator('[data-github-login]')
const promptText = (page: Page) => page.locator('[data-prompt]').first()
const optionsToggle = (page: Page) => page.locator('[data-options-toggle]')

async function noSeriousAxe(page: Page, label: string) {
  await page.waitForTimeout(900)
  const results = await new AxeBuilder({ page }).analyze()
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(
    bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    label,
  ).toEqual([])
}

test.beforeEach(async ({ context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
})

test('home → username → confirm → prompt → copy → options → paste', async ({ page }) => {
  test.setTimeout(150_000)
  await mockLookup(page, 'ok')
  await page.goto('/')
  const home = page.locator('[data-flow-steps="home"]')
  await expect(home.getByRole('listitem')).toHaveCount(3)
  await expect(home).toContainText(c.step1.text)
  await expect(home).toContainText(c.step2Note.text)
  await page.getByRole('button', { name: c.homeStart.text }).click()

  // F2: one question, one field.
  await stepIs(page, 'github')
  await expect(page.locator('[data-flow-steps="compact"] [aria-current="step"]')).toContainText(
    c.step1.text,
  )
  const field = loginField(page)
  await expect(field).toHaveAccessibleName(c.githubTitle.text)
  await expect(field).toHaveAttribute('autocapitalize', 'none')
  await expect(field).toHaveAttribute('autocomplete', 'username')
  await expect(field).toHaveAttribute('spellcheck', 'false')
  await expect(field).toHaveAttribute('enterkeyhint', 'next')
  const next = page.getByRole('button', { name: c.next.text, exact: true })
  await expect(next).toBeDisabled()

  // Not a login, then no such account: said in place, next stays closed.
  await field.fill('octo cat')
  await expect(page.getByText(c.githubInvalid.text)).toBeVisible()
  await expect(next).toBeDisabled()
  await field.fill('nobody-here')
  await expect(page.getByText(c.githubNotFound.text)).toBeVisible()
  await expect(next).toBeDisabled()

  // The real one: the confirm card shows it is them.
  await field.fill('@octo-cat')
  await expect(field).toHaveValue('octo-cat')
  const card = page.locator('[data-confirm-card]')
  await expect(card).toBeVisible()
  await expect(card).toContainText('Octo Cat')
  await expect(card).toContainText('@octo-cat')
  await expect(card).toContainText(CONTRIBUTIONS)
  await expect(card.locator('img')).toBeVisible()
  // The plain statement of where the username goes.
  await page.getByRole('button', { name: c.moduleDetails.text }).click()
  await expect(page.getByText(c.githubSends.text)).toBeVisible()
  await noSeriousAxe(page, 'github confirmed')

  // 不是你？ empties the field for another try.
  await card.getByRole('button', { name: c.githubNotYou.text }).click()
  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()
  await field.fill('octo-cat')
  await expect(card).toBeVisible()
  await field.press('Enter')

  // F3: the prompt is ready at once, before any pick.
  await stepIs(page, 'prompt')
  await expect(page.locator('[data-flow-steps="compact"] [aria-current="step"]')).toContainText(
    c.step2.text,
  )
  await expect(page.locator('[data-agent-picker] [aria-checked="true"]')).toHaveCount(0)
  await expect(page.locator('[data-agent-steps="none"]')).toBeVisible()
  await expect(page.getByText(c.hintOther.text)).toBeVisible()
  const copy = page.locator('[data-copy]')
  await expect(copy).toBeVisible()
  await copy.click()
  await expect(page.getByText(c.promptCopied.text)).toBeVisible()
  await expect(copy).toHaveAttribute('data-copied', 'true')
  const prompt = promptText(page)
  await expect(prompt).toContainText(
    '--modules git,agent,shell,semantic,leaks --github octo-cat --nonce',
  )
  await expect(prompt).not.toContainText('--emails')

  // Options stay folded and quiet until asked for.
  const toggle = optionsToggle(page)
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('[data-module="shell"]')).toBeHidden()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const shell = page.locator('[data-module="shell"]')
  await expect(shell).toBeVisible()
  await shell.click()
  // The prompt follows live, and the copied state resets.
  await expect(prompt).toContainText('--modules git,agent,semantic,leaks --github octo-cat')
  await expect(copy).not.toHaveAttribute('data-copied', 'true')
  const extra = page.getByRole('textbox', { name: c.emailLabel.text }).first()
  await extra.fill('me@school.example')
  await expect(prompt).toContainText('--github octo-cat --emails me@school.example --nonce')
  await extra.fill('me$(id)@x.example')
  await expect(page.getByText(c.emailInvalid.text)).toBeVisible()
  await expect(prompt).not.toContainText('--emails')
  await noSeriousAxe(page, 'prompt options open')

  // A pick only tailors the steps and the hint.
  await page.locator('[data-agent="codex"]').click()
  await expect(page.getByText(c.hintCodex.text)).toBeVisible()

  // The login is kept for the session.
  await page.getByRole('button', { name: c.back.text }).click()
  await stepIs(page, 'github')
  await page.reload()
  await stepIs(page, 'github')
  await expect(loginField(page)).toHaveValue('octo-cat')
  await expect(page.locator('[data-confirm-card]')).toBeVisible()
  await page.getByRole('button', { name: c.next.text, exact: true }).click()

  await stepIs(page, 'prompt')
  await page.getByRole('button', { name: c.promptDone.text }).click()
  await stepIs(page, 'paste')
  await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
  await stepIs(page, 'data')
})

test('no GitHub: a nickname for the cards, and no login in the command', async ({ page }) => {
  await mockLookup(page, 'ok')
  await page.goto('/start')
  await stepIs(page, 'github')
  await page.getByRole('button', { name: c.noGithub.text }).click()
  await expect(page.getByRole('heading', { level: 1, name: c.nicknameTitle.text })).toBeVisible()
  const nickname = page.locator('[data-nickname]')
  await expect(nickname).toHaveAccessibleName(c.nicknameTitle.text)
  await nickname.fill('星際旅人')
  await expect(page.locator('[data-github-login]')).toHaveCount(0)
  await page.getByRole('button', { name: c.next.text, exact: true }).click()
  await stepIs(page, 'prompt')
  await expect(promptText(page)).not.toContainText('--github')
  await noSeriousAxe(page, 'prompt no github')
})

test('lookup unavailable: go on with the login, sign-in offered', async ({ page }) => {
  await mockLookup(page, 'unavailable')
  await page.goto('/start')
  await loginField(page).fill('octo-cat')
  await expect(page.getByText(c.githubUnavailable.text)).toBeVisible()
  await expect(page.locator('[data-oauth-fallback]').getByRole('button')).toHaveText(
    c.githubLogin.text,
  )
  await expect(page.locator('[data-confirm-card]')).toHaveCount(0)
  const next = page.getByRole('button', { name: c.next.text, exact: true })
  await expect(next).toBeEnabled()
  await next.click()
  await stepIs(page, 'prompt')
  await expect(promptText(page)).toContainText('--github octo-cat')
})

test('lookup switched off: sign-in is the way to GitHub data', async ({ page }) => {
  await mockLookup(page, 'off')
  await page.goto('/start')
  await loginField(page).fill('octo-cat')
  await expect(page.getByText(c.githubHintLocal.text)).toBeVisible()
  await expect(page.getByText(c.githubLoginWhy.text)).toBeVisible()
  // No lookup, so nothing says the username is sent anywhere.
  await expect(page.getByRole('button', { name: c.moduleDetails.text })).toHaveCount(0)
  await page.getByRole('button', { name: c.next.text, exact: true }).click()
  await stepIs(page, 'prompt')
  await expect(promptText(page)).toContainText('--github octo-cat')
})

// ---------------------------------------------------------------------------------------------
// Evidence: every step at three sizes, options collapsed and expanded. Chromium only.

const SIZES = [
  { name: '375x812', width: 375, height: 812, mobile: true },
  { name: '393x852', width: 393, height: 852, mobile: true },
  { name: '1440x900', width: 1440, height: 900, mobile: false },
] as const

async function freshPage(browser: Browser, size: (typeof SIZES)[number], mode: LookupMode) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.mobile ? 2 : 1,
    isMobile: size.mobile,
    hasTouch: size.mobile,
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const page = await context.newPage()
  await mockLookup(page, mode)
  return page
}

const settle = (page: Page) => page.waitForTimeout(1600)

test.describe('evidence', () => {
  test.beforeEach(({ browserName }, info) =>
    test.skip(info.project.name !== 'Pixel 7' || browserName !== 'chromium'),
  )

  for (const size of SIZES) {
    test(`screenshots ${size.name}`, async ({ browser }) => {
      test.setTimeout(150_000)
      mkdirSync(out, { recursive: true })
      const page = await freshPage(browser, size, 'ok')
      const shot = async (name: string, fullPage = true) => {
        await settle(page)
        await page.screenshot({ path: join(out, `${size.name}-${name}.png`), fullPage })
      }

      await page.goto('/')
      await expect(page.locator('[data-flow-steps="home"]')).toBeVisible()
      await shot('0-home')
      await page.getByRole('button', { name: c.homeStart.text }).click()
      await stepIs(page, 'github')
      await shot('1-github-empty')
      await loginField(page).fill('nobody-here')
      await expect(page.getByText(c.githubNotFound.text)).toBeVisible()
      await shot('1-github-not-found')
      await loginField(page).fill('octo-cat')
      await expect(page.locator('[data-confirm-card]')).toBeVisible()
      await shot('1-github-confirmed')
      await page.getByRole('button', { name: c.moduleDetails.text }).click()
      await shot('1-github-details-open')
      await page.getByRole('button', { name: c.noGithub.text }).click()
      await shot('1-github-nickname')
      await page.getByRole('button', { name: c.haveGithub.text }).click()
      await expect(page.locator('[data-confirm-card]')).toBeVisible()

      await page.getByRole('button', { name: c.next.text, exact: true }).click()
      await stepIs(page, 'prompt')
      await shot('2-prompt-collapsed')
      await shot('2-prompt-collapsed-viewport', false)
      await page.locator('[data-copy]').click()
      await shot('2-prompt-copied')
      await optionsToggle(page).click()
      await shot('2-prompt-options-expanded')
      await page.locator('[data-module="shell"]').click()
      await page.getByRole('textbox', { name: c.emailLabel.text }).first().fill('me@school.example')
      await page.getByRole('button', { name: c.promptShow.text }).click()
      await shot('2-prompt-options-changed-raw')
      await page.locator('[data-agent="codex"]').click()
      await shot('2-prompt-codex')

      await page.getByRole('button', { name: c.promptDone.text }).click()
      await stepIs(page, 'paste')
      await shot('3-paste')
      await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
      await stepIs(page, 'data')
      await shot('4-data')
      await page.context().close()

      for (const mode of ['unavailable', 'off'] as const) {
        const p = await freshPage(browser, size, mode)
        await p.goto('/start')
        await loginField(p).fill('octo-cat')
        await expect(p.locator('[data-oauth-fallback]')).toBeVisible()
        await settle(p)
        await p.screenshot({ path: join(out, `${size.name}-1-github-${mode}.png`), fullPage: true })
        await p.context().close()
      }
    })
  }
})
