import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { GOLDEN, mockWorld, SELF_HOSTED } from './c1-mocks'

/*
 * C1 entry flow. Every test is recorded; the iPhone 15 videos are copied to
 * <worktree>/evidence/C1/ (gitignored) as the DoD recordings.
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C1')
const c = flowCopy

test.use({ video: { mode: 'on', size: { width: 390, height: 844 } } })

test.beforeEach(async ({ page, context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
  await mockWorld(page)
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

test('all modules on, with GitHub login', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: c.homeTitle.text })).toBeVisible()
  await noSeriousAxe(page, 'home')
  await page.getByRole('button', { name: c.homeStart.text }).click()
  await stepIs(page, 'modules')

  // Switch shell off, then log in: the switch must survive the OAuth round trip.
  await page.locator('[data-module="shell"]').click()
  await page.getByRole('button', { name: c.githubLogin.text }).click()
  await expect(page).toHaveURL(/\/start/, { timeout: 10_000 })
  await expect(page.getByText(c.githubLoggedIn.text.replace('{login}', 'octo-cat'))).toBeVisible()
  await expect(page.locator('[data-module="shell"]')).not.toBeChecked()
  await page.locator('[data-module="shell"]').click()
  await expect(page.locator('[data-module="shell"]')).toBeChecked()
  await noSeriousAxe(page, 'modules')

  // Module details are collapsed by default.
  await expect(page.getByText(c.moduleGitReads.text)).toBeHidden()
  await page.getByRole('button', { name: c.moduleDetails.text }).nth(1).click()
  await expect(page.getByText(c.moduleGitReads.text)).toBeVisible()

  await page.getByRole('textbox', { name: c.emailLabel.text }).first().fill('me@example.com')
  await page.getByRole('button', { name: c.next.text }).click()
  await stepIs(page, 'prompt')

  const prompt = page.locator('[data-prompt]')
  await expect(prompt).toContainText('--modules git,agent,shell,semantic,leaks')
  await expect(prompt).toContainText('me@example.com')
  await expect(prompt).toContainText('users.noreply.github.com')
  await expect(prompt).toContainText(/--nonce \d{8,10}/)
  await page.getByRole('button', { name: c.promptCopy.text }).click()
  await expect(page.getByText(c.promptCopied.text)).toBeVisible()
  await noSeriousAxe(page, 'prompt')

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

test('no agent', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: c.homeNoAgent.text }).click()
  await stepIs(page, 'modules')
  await expect(page.locator('[data-module="semantic"]')).toBeDisabled()
  await expect(page.locator('[data-module="semantic"]')).not.toBeChecked()
  await page.getByRole('button', { name: c.next.text }).click()
  await stepIs(page, 'prompt')
  await expect(page.getByRole('heading', { name: c.promptTitleNoAgent.text })).toBeVisible()
  const lines = page.locator('[data-prompt] p')
  await expect(lines).toHaveCount(1)
  await expect(lines.first()).toContainText(
    /^npx .* collect --modules git,agent,shell,leaks .* && npx .* finalize$/,
  )
  await finishFromPrompt(page, GOLDEN.noAgent)
})

test('no GitHub', async ({ page }) => {
  await page.goto('/start')
  await stepIs(page, 'modules')
  await page.locator('[data-module="github"]').click()
  await expect(page.getByRole('button', { name: c.githubLogin.text })).toBeHidden()
  await page.getByRole('textbox', { name: c.nicknameLabel.text }).fill('星際旅人')
  await page.getByRole('button', { name: c.next.text }).click()
  await stepIs(page, 'prompt')
  await finishFromPrompt(page, GOLDEN.noGithub)
})

test('quiz only', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: c.homeQuizOnly.text }).click()
  await expect(page).toHaveURL(/\/quiz$/)
  await expect(page.locator('main[data-route="quiz"]')).toBeAttached()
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

test('GitHub callback failure offers retry and a nickname', async ({ page }) => {
  await page.goto('/auth/github?code=x&state=forged')
  await expect(page.getByRole('status')).toHaveText(c.authFailed.text)
  // The code never stays in the address bar.
  expect(page.url()).not.toContain('code=')
  await expect(page.getByRole('button', { name: c.authRetry.text })).toBeVisible()
  await noSeriousAxe(page, 'auth failed')
  await page.getByRole('button', { name: c.authSkip.text }).click()
  await stepIs(page, 'modules')
  await expect(page.getByRole('textbox', { name: c.nicknameLabel.text })).toBeVisible()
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
