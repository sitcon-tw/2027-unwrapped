import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { AGENTS } from '../src/flow/agents'
import { API, GOLDEN, SELF_HOSTED } from './c1-mocks'
import { mockLookup, SOME_PUBLIC_COMMITS } from './helpers/lookup'
import { chooseScopes, tradeoffSheet } from './helpers/scope'

/*
 * C1 entry flow, on U2a's steps: home -> the parts to open (GitHub and the coding agent) ->
 * your GitHub (the mocked lookup confirms octo-cat, public commits only) -> prompt -> paste ->
 * data -> stories. Also the agent picker by keyboard (from U1b's
 * suite), the OAuth fallback when the lookup is busy, and /settings. Every test is recorded; the
 * iPhone 15 videos are copied to <worktree>/evidence/C1/ (gitignored) as the DoD recordings.
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C1')
const c = flowCopy

test.use({ video: { mode: 'on', size: { width: 390, height: 844 } } })

test.beforeEach(async ({ page, context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
  await mockLookup(page, 'ok')
})

test.afterEach(async ({ page }, info) => {
  const video = page.video()
  await page.close()
  if (!video || !info.project.name.startsWith('iPhone')) return
  mkdirSync(out, { recursive: true })
  const slug = info.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  await video.saveAs(join(out, `${slug}.webm`))
})

const status = (page: Page) => page.locator('[data-paste-status]')
const stepIs = (page: Page, step: string) =>
  expect(page.locator(`[data-step="${step}"]`)).toBeVisible()
const loginField = (page: Page) => page.locator('[data-github-login]')
const next = (page: Page) => page.getByRole('button', { name: c.next.text, exact: true })
const radio = (page: Page, agent: string) => page.locator(`[data-agent="${agent}"]`)

async function noSeriousAxe(page: Page, label: string) {
  // Wait for enter animations so contrast is measured on settled elements.
  await page.waitForTimeout(900)
  const results = await new AxeBuilder({ page }).analyze()
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(
    bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    label,
  ).toEqual([])
}

/** Every token of the rendered prompt sits on one line box: nothing breaks inside a token. */
async function expectNoTokenBreaks(page: Page) {
  const tokens = page.locator('[data-prompt] code[data-token]')
  expect(await tokens.count()).toBeGreaterThan(5)
  const broken = await tokens.evaluateAll((els) =>
    els.filter((el) => el.getClientRects().length !== 1).map((el) => el.textContent),
  )
  expect(broken).toEqual([])
}

/** WebKit only tabs to form fields unless Option is held, as in Safari. */
const tabKey = (page: Page) =>
  page.context().browser()?.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab'

/** /start with GitHub and the coding agent chosen. */
async function startFlow(page: Page) {
  await page.goto('/start')
  await chooseScopes(page, ['github', 'local'])
}

/**
 * F2 with the username: the confirm card shows; going on without signing in asks first (the
 * public-only trade-off sheet), then the public commits are read and the prompt follows.
 */
async function confirmGithub(page: Page) {
  await stepIs(page, 'github')
  await loginField(page).fill('octo-cat')
  await expect(page.locator('[data-confirm-card]')).toBeVisible()
  await next(page).click()
  const publicOnly = tradeoffSheet(page, 'github-public')
  await expect(publicOnly.sheet).toBeVisible()
  await publicOnly.confirm()
  await stepIs(page, 'prompt')
}

async function paste(page: Page, text: string) {
  await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(text)
}

async function finishFromPrompt(page: Page, golden: string) {
  await page.getByRole('button', { name: c.promptDone.text }).click()
  await stepIs(page, 'paste')
  await paste(page, golden)
  await stepIs(page, 'data')
  await expect(page.getByRole('heading', { name: c.dataTitle.text })).toBeVisible()
  await page.getByRole('button', { name: c.dataStart.text }).click()
  await expect(page).toHaveURL(/\/story$/, { timeout: 5000 })
  await expect(page.locator('main[data-route="story"]')).toBeAttached()
}

test('all modules on, with the GitHub username', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: c.homeTitle.text })).toBeVisible()
  await noSeriousAxe(page, 'home')
  await page.getByRole('button', { name: c.homeStart.text }).click()
  await stepIs(page, 'scope')
  await noSeriousAxe(page, 'scope')
  await chooseScopes(page, ['github', 'local'])
  await stepIs(page, 'github')
  await noSeriousAxe(page, 'github')
  await confirmGithub(page)

  // The prompt is ready at once, with every module and the login.
  const prompt = page.locator('[data-prompt]').first()
  await expect(prompt).toContainText('--modules git,agent,shell,semantic,leaks')
  await expect(prompt).toContainText('--github octo-cat')
  await expect(prompt).toContainText(/--nonce \d{8,10}/)
  await page.getByRole('button', { name: c.promptCopy.text }).click()
  await expect(page.getByText(c.promptCopied.text)).toBeVisible()
  await noSeriousAxe(page, 'prompt')

  // Switch shell off in the options, then come back: the switch is kept for the session.
  const toggle = page.getByRole('button', { name: c.optionsToggle.text })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await page.locator('[data-module="shell"]').click()
  await expect(prompt).toContainText('--modules git,agent,semantic,leaks')
  await page.getByRole('button', { name: c.back.text }).click()
  await stepIs(page, 'github')
  await next(page).click()
  await tradeoffSheet(page, 'github-public').confirm()
  await stepIs(page, 'prompt')
  await expect(prompt).toContainText('--modules git,agent,semantic,leaks')

  await page.getByRole('button', { name: c.promptDone.text }).click()
  await stepIs(page, 'paste')
  await noSeriousAxe(page, 'paste')
  await paste(page, GOLDEN.full)
  // The golden string was made by another prompt: warn, but keep going.
  await expect(status(page)).toHaveText(c.warnNonce.text)
  await stepIs(page, 'data')
  for (const id of ['git', 'agent', 'shell', 'semantic', 'leaks']) {
    await expect(page.locator(`[data-group="${id}"]`)).toBeVisible()
  }
  const raw = page.getByRole('button', { name: c.dataRaw.text })
  await raw.click()
  await expect(raw).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('[data-raw]')).toContainText('SC42.1')
  await noSeriousAxe(page, 'data')
  await page.getByRole('button', { name: c.dataStart.text }).click()
  await expect(page).toHaveURL(/\/story$/, { timeout: 5000 })
  await expect(page.locator('main[data-route="story"]')).toBeAttached()
})

test('the agent picker by keyboard, and the raw prompt unbroken', async ({ page }) => {
  test.setTimeout(90_000)
  await startFlow(page)
  await confirmGithub(page)
  const picker = page.getByRole('radiogroup', { name: c.promptPick.text })
  await expect(picker.getByRole('radio')).toHaveCount(AGENTS.length)
  // Nothing picked yet: the generic steps.
  await expect(page.locator('[data-agent-steps="none"]')).toBeVisible()

  // Tab into the group, arrows move and pick, as in a native radio set.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press(tabKey(page))
    const inPicker = await page.evaluate(
      () => document.activeElement?.closest('[data-agent-picker]') !== null,
    )
    if (inPicker) break
  }
  await expect(radio(page, 'claude-code')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(radio(page, 'claude-code')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'codex')).toBeFocused()
  await expect(radio(page, 'codex')).toHaveAttribute('aria-checked', 'true')
  await expect(radio(page, 'claude-code')).toHaveAttribute('aria-checked', 'false')
  await expect(page.locator('[data-agent-steps="codex"]')).toBeVisible()
  await expect(page.getByText(c.hintCodex.text)).toBeVisible()

  const show = page.getByRole('button', { name: c.promptShow.text })
  await show.click()
  await expect(show).toHaveAttribute('aria-expanded', 'true')
  await expectNoTokenBreaks(page)

  // The pick survives a reload (session).
  await page.reload()
  await stepIs(page, 'prompt')
  await expect(radio(page, 'codex')).toHaveAttribute('aria-checked', 'true')
})

test('no agent', async ({ page }) => {
  test.setTimeout(90_000)
  await startFlow(page)
  await confirmGithub(page)
  // Picking 「沒有 agent」 asks first (the terminal trade-off sheet), then puts its one line on
  // screen, with the skip just above it.
  await radio(page, 'terminal').click()
  await tradeoffSheet(page, 'terminal').confirm()
  await expect(radio(page, 'terminal')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('button', { name: c.promptSkip.text })).toBeVisible()
  await expect(page.getByText(c.promptOpenTerminal.text)).toBeVisible()
  const lines = page.locator('[data-prompt] p')
  await expect(lines).toHaveCount(1)
  await expect(lines.first()).toContainText(
    /^npx .* collect --modules git,agent,shell,leaks .* && npx .* finalize$/,
  )
  await expectNoTokenBreaks(page)
  await noSeriousAxe(page, 'prompt terminal')
  await finishFromPrompt(page, GOLDEN.noAgent)
})

test('lookup busy: GitHub sign-in survives the round trip', async ({ page }) => {
  await mockLookup(page, 'unavailable')
  await startFlow(page)
  await stepIs(page, 'github')
  await page
    .locator('[data-github-signin]')
    .getByRole('button', { name: c.githubLogin.text })
    .click()
  await expect(page).toHaveURL(/\/start/, { timeout: 10_000 })
  await stepIs(page, 'github')
  // The signed-in snapshot confirms the login without asking again, and needs no sheet.
  await expect(page.locator('[data-confirm-card]')).toBeVisible()
  await next(page).click()
  await stepIs(page, 'prompt')
  await expect(page.locator('[data-prompt]').first()).toContainText('--github octo-cat')
})

test('public commits: read for the login, shown on the way back', async ({ page }) => {
  await mockLookup(page, 'ok', { publicCommits: SOME_PUBLIC_COMMITS })
  const asked = page.waitForRequest((r) =>
    /\/v1\/github\/users\/octo-cat\/commits\?year=2026$/.test(r.url()),
  )
  await startFlow(page)
  await confirmGithub(page)
  await asked
  await page.locator('[data-step="prompt"]').getByRole('button', { name: c.back.text }).click()
  await stepIs(page, 'github')
  await expect(page.locator('[data-public-count]')).toHaveText(
    c.githubPublicCount.text.replace('{repos}', '1').replace('{commits}', '3'),
  )
})

test('public commits unreadable: says so, and the next press goes on', async ({ page }) => {
  await page.route(`${API}/v1/github/users/*/commits*`, (route) =>
    route.fulfill({
      status: 503,
      headers: { 'access-control-allow-origin': '*', 'retry-after': '60' },
      contentType: 'application/problem+json',
      body: JSON.stringify({ type: 'about:blank', title: 'Unavailable', status: 503 }),
    }),
  )
  await startFlow(page)
  await loginField(page).fill('octo-cat')
  await expect(page.locator('[data-confirm-card]')).toBeVisible()
  await next(page).click()
  await tradeoffSheet(page, 'github-public').confirm()
  await expect(page.locator('[data-public-commits="failed"]')).toHaveText(c.githubPublicFailed.text)
  await stepIs(page, 'github')
  await next(page).click()
  await stepIs(page, 'prompt')
})

test('skip: no agent, GitHub only, after a sheet that says what is lost', async ({ page }) => {
  await startFlow(page)
  await confirmGithub(page)
  const skip = page.getByRole('button', { name: c.promptSkip.text })
  // The skip only shows once the person says they have no agent.
  await expect(skip).toHaveCount(0)
  await radio(page, 'terminal').click()
  // Picking the terminal is itself a second-best path: its sheet first.
  await tradeoffSheet(page, 'terminal').confirm()
  // The command stays: they can still run it.
  await expect(page.locator('[data-prompt] p')).toHaveCount(1)
  await skip.click()
  const { sheet, cancel, confirm } = tradeoffSheet(page, 'skip-local')
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText(c.tradeoffSkipLocalAdvice.text)
  // Back is the default: nothing is skipped.
  await cancel()
  await expect(sheet).toHaveCount(0)
  await stepIs(page, 'prompt')
  await skip.click()
  await confirm()
  await expect(page).toHaveURL(/\/story/)
  await expect(page.locator('[data-story-player]')).toBeVisible({ timeout: 15_000 })
})

test('CRC error asks to copy again, then recovers', async ({ page }) => {
  await page.goto('/start?step=paste')
  await stepIs(page, 'paste')
  const broken =
    GOLDEN.full.slice(0, 40) + (GOLDEN.full[40] === 'A' ? 'B' : 'A') + GOLDEN.full.slice(41)
  await paste(page, broken)
  await expect(status(page)).toHaveText(c.errChecksum.text)
  await expect(status(page)).toHaveAttribute('data-paste-status', 'crc_mismatch')
  await noSeriousAxe(page, 'paste error')
  await paste(page, 'just some chat text')
  await expect(status(page)).toHaveText(c.errNotFound.text)
  await paste(page, GOLDEN.full)
  await stepIs(page, 'data')
})

test('dropping sc42.txt decodes it', async ({ page }) => {
  await page.goto('/start?step=paste')
  await stepIs(page, 'paste')
  const drop = await page.evaluateHandle((text) => {
    const dt = new DataTransfer()
    dt.items.add(new File([`${text}\n`], 'sc42.txt', { type: 'text/plain' }))
    return dt
  }, GOLDEN.full)
  await page.dispatchEvent('[data-dropzone]', 'dragover', { dataTransfer: drop })
  await page.dispatchEvent('[data-dropzone]', 'drop', { dataTransfer: drop })
  await stepIs(page, 'data')
  await expect(page.locator('[data-group="git"]')).toBeVisible()
})

test('GitHub callback failure offers retry and a way back', async ({ page }) => {
  await page.goto('/auth/github?code=x&state=forged')
  await expect(page.getByRole('status')).toHaveText(c.authFailed.text)
  // The code never stays in the address bar.
  expect(page.url()).not.toContain('code=')
  await expect(page.getByRole('button', { name: c.authRetry.text })).toBeVisible()
  await noSeriousAxe(page, 'auth failed')
  await page.getByRole('button', { name: c.authSkip.text }).click()
  await stepIs(page, 'github')
  await expect(loginField(page)).toBeVisible()
})

test.describe('/settings', () => {
  test('an allowlisted backend applies without a dialog', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.locator('[data-backend-host]')).toHaveText('api.test')
    await expect(page.locator('[data-backend-status]')).toHaveText(c.settingsOnline.text)
    await noSeriousAxe(page, 'settings')
    await page.getByRole('textbox', { name: c.settingsCustom.text }).fill('https://api.test/')
    await page.getByRole('button', { name: c.settingsApply.text }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.locator('[data-backend-host]')).toHaveText('api.test')
  })

  test('a custom backend needs the host confirmed, and cancel goes back', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.locator('[data-backend-status]')).toHaveText(c.settingsOnline.text)
    const host = new URL(SELF_HOSTED).host
    await page.getByRole('textbox', { name: c.settingsCustom.text }).fill(SELF_HOSTED)
    await page.getByRole('button', { name: c.settingsApply.text }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText(c.settingsConfirmBody.text.replace('{host}', host))
    await noSeriousAxe(page, 'confirm dialog')
    await dialog.getByRole('button', { name: c.cancel.text }).first().click()
    await expect(dialog).toBeHidden()
    await expect(page.locator('[data-backend-host]')).toHaveText('api.test')

    await page.getByRole('button', { name: c.settingsApply.text }).click()
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: c.settingsConfirm.text }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator('[data-backend-host]')).toHaveText(host)
    await expect(page.locator('[data-backend-status]')).toHaveText(c.settingsOnline.text)
    // Confirmation is memory only: nothing about the custom host in Web Storage.
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
    expect(stored).not.toContain('self.example')
  })

  test('a malformed address is refused', async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('textbox', { name: c.settingsCustom.text }).fill('http://plain.example')
    await page.getByRole('button', { name: c.settingsApply.text }).click()
    await expect(page.getByRole('textbox', { name: c.settingsCustom.text })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expect(page.getByRole('dialog')).toBeHidden()
  })
})
