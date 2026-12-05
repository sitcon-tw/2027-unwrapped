import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import AxeBuilder from '@axe-core/playwright'
import { type Browser, expect, type Page, test } from '@playwright/test'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { GOLDEN, mockWorld } from './c1-mocks'

/*
 * U1b first-run clarity: home → modules (the three-step strip) → prompt (agent picker, copy,
 * the raw prompt) → paste, on iPhone 15 and Pixel 7, with the picker driven by keyboard only.
 * Evidence (screenshots at three sizes, the agent-switch recording) goes to
 * <worktree>/evidence/U1b/ (gitignored).
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'U1b')
const c = flowCopy

const stepIs = (page: Page, step: string) =>
  expect(page.locator(`[data-step="${step}"]`)).toBeVisible()
const radio = (page: Page, agent: string) => page.locator(`[data-agent="${agent}"]`)

async function noSeriousAxe(page: Page, label: string) {
  // Let enter animations settle so contrast is measured on final elements.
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

/** Tab forward until focus lands in the agent picker; fails if it takes more than `max` presses. */
async function tabIntoPicker(page: Page, max = 12) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(tabKey(page))
    const inPicker = await page.evaluate(
      () => document.activeElement?.closest('[data-agent-picker]') !== null,
    )
    if (inPicker) return
  }
  throw new Error('keyboard focus never reached the agent picker')
}

test.beforeEach(async ({ page, context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
  await mockWorld(page)
})

test('home → modules → prompt (Codex by keyboard, copy, raw prompt) → paste', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/')
  // Home already tells the deal in three steps, under the call to action.
  await expect(page.locator('[data-flow-steps="home"]').getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: c.homeStart.text }).click()
  await stepIs(page, 'modules')

  // The deal, before any question: three labelled steps, ① current, ② carrying the promise.
  const strip = page.locator('[data-flow-steps="intro"]')
  await expect(strip).toBeVisible()
  await expect(strip.getByRole('listitem')).toHaveCount(3)
  await expect(strip.locator('[aria-current="step"]')).toContainText(c.step1.text)
  await expect(strip).toContainText(c.homePrivacy.text)
  await expect(page.getByRole('heading', { level: 1, name: c.modulesTitle.text })).toBeVisible()
  // Rows say what they give you; the disclosure is no longer the only text.
  await expect(page.getByText(c.moduleShellGives.text)).toBeVisible()
  await expect(page.getByText(c.moduleShellReads.text)).toBeHidden()
  await page.getByRole('button', { name: c.moduleDetails.text }).nth(3).click()
  await expect(page.getByText(c.moduleShellReads.text)).toBeVisible()
  await noSeriousAxe(page, 'modules')

  await page.getByRole('button', { name: c.next.text }).click()
  await stepIs(page, 'prompt')
  await expect(page.locator('[data-flow-steps="compact"] [aria-current="step"]')).toContainText(
    c.step2.text,
  )
  const picker = page.getByRole('radiogroup', { name: c.promptTitle.text })
  await expect(picker.getByRole('radio')).toHaveCount(7)
  // Nothing picked yet: no steps until a pick.
  await expect(page.locator('[data-agent-steps]')).toHaveCount(0)

  // Keyboard only: Tab into the group, arrows move and pick.
  await tabIntoPicker(page)
  await expect(radio(page, 'claude-code')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(radio(page, 'claude-code')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'codex')).toBeFocused()
  await expect(radio(page, 'codex')).toHaveAttribute('aria-checked', 'true')
  await expect(radio(page, 'claude-code')).toHaveAttribute('aria-checked', 'false')
  await expect(page.locator('[data-agent-steps="codex"]')).toBeVisible()
  await expect(page.getByText(c.hintCodex.text)).toBeVisible()
  await expect(
    page.getByText(c.promptOpen.text.replace('{agent}', c.agentCodex.text)),
  ).toBeVisible()

  // Tab leaves the group in one press (roving focus), towards the copy button.
  await page.keyboard.press(tabKey(page))
  await expect(page.locator('[data-copy]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText(c.promptCopied.text)).toBeVisible()
  await expect(page.locator('[data-copy]')).toHaveAttribute('data-copied', 'true')

  // The raw prompt is one tap away, as code, with no token broken across lines.
  const show = page.getByRole('button', { name: c.promptShow.text })
  await show.click()
  await expect(show).toHaveAttribute('aria-expanded', 'true')
  const prompt = page.locator('[data-prompt]')
  await expect(prompt).toBeVisible()
  await expect(prompt).toContainText('--modules git,agent,shell,semantic,leaks')
  await expect(prompt).toContainText(/--nonce \d{8,10}/)
  await expectNoTokenBreaks(page)
  await noSeriousAxe(page, 'prompt')

  // The pick survives a reload (session), and the primary action moves on.
  await page.reload()
  await stepIs(page, 'prompt')
  await expect(radio(page, 'codex')).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: c.promptDone.text }).click()
  await stepIs(page, 'paste')
  await expect(page.locator('[data-flow-steps="compact"] [aria-current="step"]')).toContainText(
    c.step3.text,
  )
  await expect(page.getByText(c.pasteNext.text)).toBeVisible()
  await noSeriousAxe(page, 'paste')
  // Back returns to the prompt without the browser's back button.
  await page.getByRole('button', { name: c.back.text }).click()
  await stepIs(page, 'prompt')
})

test('「我沒有 agent」 preselects the terminal, with its one line visible', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: c.homeNoAgent.text }).click()
  await stepIs(page, 'modules')
  await expect(page.getByText(c.moduleSemanticNeedsAgent.text)).toBeVisible()
  await page.getByRole('button', { name: c.next.text }).click()
  await stepIs(page, 'prompt')
  await expect(radio(page, 'terminal')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText(c.promptOpenTerminal.text)).toBeVisible()
  const lines = page.locator('[data-prompt] p')
  await expect(lines).toHaveCount(1)
  await expect(lines.first()).toContainText(
    /^npx .* collect --modules git,agent,shell,leaks .* && npx .* finalize$/,
  )
  await expectNoTokenBreaks(page)
  await noSeriousAxe(page, 'prompt terminal')
})

// ---------------------------------------------------------------------------------------------
// Evidence: screenshots of every step at three sizes, and the agent-switch recording. Chromium
// only (one set is enough); fresh contexts so desktop is a real desktop viewport.

const SIZES = [
  { name: '375x812', width: 375, height: 812, mobile: true },
  { name: '393x852', width: 393, height: 852, mobile: true },
  { name: '1440x900', width: 1440, height: 900, mobile: false },
] as const

async function freshPage(browser: Browser, size: (typeof SIZES)[number], video?: string) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.mobile ? 2 : 1,
    isMobile: size.mobile,
    hasTouch: size.mobile,
    permissions: ['clipboard-read', 'clipboard-write'],
    ...(video
      ? { recordVideo: { dir: video, size: { width: size.width, height: size.height } } }
      : {}),
  })
  const page = await context.newPage()
  await mockWorld(page)
  return page
}

const settle = (page: Page) => page.waitForTimeout(1400)

test.describe('evidence', () => {
  // One set is enough: the Pixel 7 project (Chromium); the contexts set their own viewports.
  test.beforeEach(({ browserName }, info) =>
    test.skip(info.project.name !== 'Pixel 7' || browserName !== 'chromium'),
  )

  for (const size of SIZES) {
    test(`screenshots ${size.name}`, async ({ browser }) => {
      test.setTimeout(120_000)
      mkdirSync(out, { recursive: true })
      const page = await freshPage(browser, size)
      const shot = async (name: string) => {
        await settle(page)
        await page.screenshot({ path: join(out, `${size.name}-${name}.png`), fullPage: true })
      }

      await page.goto('/')
      await expect(page.locator('[data-flow-steps="home"]')).toBeVisible()
      await shot('0-home')
      await page.getByRole('button', { name: c.homeStart.text }).click()
      await stepIs(page, 'modules')
      await shot('1-modules')
      await page.getByRole('button', { name: c.moduleDetails.text }).nth(1).click()
      await shot('1-modules-details-open')

      await page.getByRole('button', { name: c.next.text }).click()
      await stepIs(page, 'prompt')
      await shot('2-prompt-unpicked')
      await radio(page, 'codex').click()
      await page.locator('[data-copy]').click()
      await shot('2-prompt-codex-copied')
      await page.getByRole('button', { name: c.promptShow.text }).click()
      await shot('2-prompt-codex-raw')
      await radio(page, 'terminal').click()
      await shot('2-prompt-terminal')

      await page.getByRole('button', { name: c.promptDone.text }).click()
      await stepIs(page, 'paste')
      await shot('3-paste')
      await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN.full)
      await stepIs(page, 'data')
      await shot('4-data')
      await page.context().close()
    })
  }

  test('recording: switching agents on the prompt step', async ({ browser }) => {
    test.setTimeout(120_000)
    mkdirSync(out, { recursive: true })
    const page = await freshPage(browser, SIZES[1], join(out, 'video-tmp'))
    await page.goto('/start?step=prompt')
    await stepIs(page, 'prompt')
    await page.waitForTimeout(1200)
    for (const agent of [
      'claude-code',
      'codex',
      'gemini',
      'cursor',
      'copilot',
      'other',
      'terminal',
    ]) {
      await radio(page, agent).click()
      await page.waitForTimeout(900)
    }
    // And by keyboard, back through the row.
    await radio(page, 'terminal').focus()
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('ArrowLeft')
      await page.waitForTimeout(500)
    }
    await page.locator('[data-copy]').click()
    await page.waitForTimeout(1200)
    const video = page.video()
    await page.context().close()
    await video?.saveAs(join(out, 'prompt-agent-switch.webm'))
  })
})
