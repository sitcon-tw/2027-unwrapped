// D2: steps of the whole flow, shared by the flow, gesture, a11y and perf suites. Waits only on
// app state (data attributes, URLs, roles), never on wall-clock sleeps.
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'
import { flowCopy as c } from '@unwrapped/content/copy/flow'

import { GOLDEN } from './d2-backend'
import { tapAt } from './gestures'

export const ROOT = join(import.meta.dirname, '..', '..', '..', '..')
export const EVIDENCE = join(ROOT, 'evidence', 'D2')

export function evidenceDir(...parts: string[]): string {
  const dir = join(EVIDENCE, ...parts)
  mkdirSync(dir, { recursive: true })
  return dir
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

export type Role = 'full' | 'no-agent' | 'no-github' | 'sparse'

const GOLDEN_BY_ROLE: Record<Role, () => string> = {
  full: () => GOLDEN.full,
  'no-agent': () => GOLDEN.noAgent,
  'no-github': () => GOLDEN.noGithub,
  sparse: () => SPARSE,
}

// The codec's sparse golden vector (C1's mocks carry only three).
const SPARSE = (
  JSON.parse(readFileSync(join(ROOT, 'packages/codec/test/vectors/sparse.json'), 'utf8')) as {
    string: string
  }
).string

export const player = (page: Page): Locator => page.locator('[data-story-player]')
export const stepIs = (page: Page, step: string) =>
  expect(page.locator(`[data-step="${step}"]`)).toBeVisible()

/** Serious or critical axe violations on the page as `rule: targets`. */
export async function seriousAxe(page: Page, include?: string): Promise<string[]> {
  let builder = new AxeBuilder({ page })
  if (include) builder = builder.include(include)
  const results = await builder.analyze()
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

/**
 * Home -> F2 your GitHub (the mocked lookup confirms octo-cat | a nickname) -> F3 prompt
 * (copied) -> F4 paste -> F5 data. Ends on F5 with the decoded data on screen.
 */
export async function enterData(page: Page, role: Role): Promise<void> {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: c.homeTitle.text })).toBeVisible()
  if (role === 'no-agent') await page.getByRole('button', { name: c.homeNoAgent.text }).click()
  else await page.getByRole('button', { name: c.homeStart.text }).click()
  await stepIs(page, 'github')

  if (role === 'no-github' || role === 'sparse') {
    await page.getByRole('button', { name: c.noGithub.text }).click()
    await page.getByRole('textbox', { name: c.nicknameTitle.text }).fill('星際旅人')
  } else {
    await page.getByRole('textbox', { name: c.githubTitle.text }).fill('octo-cat')
    await expect(page.locator('[data-confirm-card]')).toBeVisible()
  }
  await page.getByRole('button', { name: c.next.text, exact: true }).click()
  await stepIs(page, 'prompt')
  await page.getByRole('button', { name: c.promptCopy.text }).click()
  await expect(page.getByText(c.promptCopied.text)).toBeVisible()
  await page.getByRole('button', { name: c.promptDone.text }).click()
  await stepIs(page, 'paste')
  await page.getByRole('textbox', { name: c.pasteTitle.text }).fill(GOLDEN_BY_ROLE[role]())
  await stepIs(page, 'data')
  await expect(page.getByRole('heading', { name: c.dataTitle.text })).toBeVisible()
}

/** F5 -> P0: start the stories and wait for the player. */
export async function startStories(page: Page): Promise<void> {
  await page.getByRole('button', { name: c.dataStart.text }).click()
  await expect(page).toHaveURL(/\/story$/, { timeout: 10_000 })
  await expect(player(page)).toBeVisible()
}

/** The player's current item key; null once the player is gone (handed over to /cards). */
export async function currentItem(page: Page): Promise<string | null> {
  // count() first: getAttribute() would wait for a player that has already unmounted while the
  // URL still reads /story.
  if ((await player(page).count()) === 0) return null
  return player(page)
    .getAttribute('data-item', { timeout: 1000 })
    .catch(() => null)
}

/**
 * Step forward with `next` until the player hands over to /cards. Returns the items seen, in
 * order. Each step waits for the item to change, so a slow machine only makes it slower.
 */
export async function playToCards(
  page: Page,
  next: (page: Page, item: string, i: number) => Promise<void>,
  max = 60,
): Promise<string[]> {
  const seen: string[] = []
  for (let i = 0; i < max; i++) {
    // Between two pages the player can be missing for a moment: wait for the next one, or
    // for the hand-over to /cards.
    let item = null as string | null
    await expect
      .poll(
        async () => {
          if (/\/cards/.test(page.url())) return true
          item = await currentItem(page)
          return item !== null
        },
        { timeout: 15_000 },
      )
      .toBe(true)
    if (item === null) return seen
    seen.push(item)
    await next(page, item, i)
    await expect
      .poll(async () => (/\/cards/.test(page.url()) ? '<cards>' : await currentItem(page)), {
        timeout: 15_000,
      })
      .not.toBe(item)
  }
  await expect(page).toHaveURL(/\/cards/, { timeout: 15_000 })
  return seen
}

/** A finger tap on the right 12% of the player, mid-height (see helpers/gestures.ts). */
export async function tapForward(page: Page): Promise<void> {
  const box = (await player(page).boundingBox())!
  await tapAt(player(page), box.width * 0.88, box.height * 0.5)
}
