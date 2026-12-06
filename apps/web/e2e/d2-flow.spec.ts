import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { type Backend, mockBackend, recordStorage, storageDump } from './helpers/d2-backend'
import {
  enterData,
  evidenceDir,
  player,
  playToCards,
  type Role,
  slug,
  startStories,
  tapForward,
} from './helpers/d2-flow'
import { dragBy, pressAt } from './helpers/gestures'

/*
 * D2: the whole flow (PLAN-impl §5.3) on iPhone 15 and Pixel 7, once per fixture, against a
 * production build with a mocked backend:
 *   your GitHub (the lookup confirms it | is busy) -> prompt copied -> paste -> F5 -> every
 *   story (tap, long press, act swipe; Esc is in d2-gestures) -> cards page -> download A, B, C
 *   -> README opt-in upload -> delete from /me.
 * github-only runs the quiz instead of the paste and stories.
 * Evidence: <worktree>/evidence/D2/flow/<project>/<role>-*.{png,json}.
 */

test.describe.configure({ mode: 'serial' })

const ROLES: Role[] = ['full', 'no-agent', 'no-github', 'sparse']

test.beforeEach(async ({ context, browserName }) => {
  if (browserName === 'chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await recordStorage(context)
})

/** Hold a finger-like press: the player pauses, and resumes on release. */
async function longPress(page: Page) {
  const box = (await player(page).boundingBox())!
  const release = await pressAt(player(page), box.width / 2, box.height / 2)
  await expect(player(page)).toHaveAttribute('data-paused', 'true')
  // That the item holds while paused is checked on story time in d2-gestures.
  await release()
  await expect(player(page)).not.toHaveAttribute('data-paused')
}

/** A horizontal swipe right-to-left from inside the screen: the next act. */
async function swipeNextAct(page: Page) {
  const box = (await player(page).boundingBox())!
  await dragBy(player(page), [box.width - 60, box.height / 2], [40, box.height / 2])
}

/** A horizontal swipe left-to-right from inside the screen: the previous act. */
async function swipePrevAct(page: Page) {
  const box = (await player(page).boundingBox())!
  await dragBy(player(page), [60, box.height / 2], [box.width - 40, box.height / 2])
}

/** Download the card on screen; checks it is a 1080-wide PNG and keeps it as evidence. */
async function downloadCard(page: Page, id: string, dir: string, prefix: string) {
  await expect(page.getByTestId(`card-${id}`)).toHaveAttribute('data-ready', 'true', {
    timeout: 60_000,
  })
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download').click(),
  ])
  const path = join(dir, `${prefix}-card-${id}-${download.suggestedFilename()}`)
  await download.saveAs(path)
  const buf = readFileSync(path)
  expect(buf.subarray(1, 4).toString()).toBe('PNG')
  expect(buf.readUInt32BE(16)).toBe(1080)
}

/** Signed distance of card `id`'s centre from the viewport's centre, in px. */
async function offCentre(page: Page, id: string): Promise<number> {
  const box = await page.getByTestId(`card-${id}`).boundingBox()
  if (!box) return Number.POSITIVE_INFINITY
  return box.x + box.width / 2 - page.viewportSize()!.width / 2
}

/** Flip the carousel with ←→ until card `id` is the centred one. */
async function showCard(page: Page, id: string) {
  for (let i = 0; i < 5; i++) {
    const d = await offCentre(page, id)
    if (Math.abs(d) < 24) return
    await page.keyboard.press(d > 0 ? 'ArrowRight' : 'ArrowLeft')
    // Smooth scroll settles on a snap point; wait for the distance to stop changing.
    let last = Number.NaN
    await expect
      .poll(async () => {
        const now = await offCentre(page, id)
        const still = Math.abs(now - last) < 1
        last = now
        return still
      })
      .toBe(true)
  }
  expect(Math.abs(await offCentre(page, id))).toBeLessThan(24)
}

/** Upload the README card, then delete it from /me in the same page lifetime. */
async function uploadAndDelete(page: Page, backend: Backend) {
  const optin = page.getByTestId('readme-optin')
  await expect(optin).toBeVisible()
  await page.getByTestId('readme-toggle').click()
  await expect(page.getByTestId('readme-fields')).toBeVisible()
  const posted = page.waitForRequest((r) => r.url().endsWith('/v1/cards') && r.method() === 'POST')
  await page.getByTestId('readme-agree').click()
  await posted
  const deleteLink = (await page.getByTestId('readme-delete-link-value').textContent())!
  expect(deleteLink).toMatch(/\/me#del=/)
  // In-app navigation keeps the in-memory upload list.
  await page.evaluate(() => {
    history.pushState({}, '', '/me')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByTestId('me-item')).toHaveCount(1)
  await page.getByTestId('me-delete').click()
  await page.getByTestId('me-confirm-delete').click()
  await expect(page.getByTestId('me-empty')).toBeVisible()
  expect([...backend.cards.values()].every((c) => c.deleted)).toBe(true)
  const writes = await storageDump(page)
  for (const c of backend.cards.values()) expect(writes).not.toContain(c.token)
}

for (const role of ROLES) {
  test(`${role}: paste -> stories -> cards -> upload -> delete`, async ({ page }, info) => {
    test.setTimeout(300_000)
    const dir = evidenceDir('flow', slug(info.project.name))
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const backend = await mockBackend(page)

    await enterData(page, role)
    await page.screenshot({ path: join(dir, `${role}-1-data.png`) })
    await startStories(page)

    const gestures: string[] = []
    const seen = await playToCards(page, async (p, item, i) => {
      if (i === 1) {
        await longPress(p)
        gestures.push(`long-press@${item}`)
      }
      if (item === 'act-2' && !gestures.some((g) => g.startsWith('swipe'))) {
        // Swipe on to act 3 and back: both directions of an act jump. Back lands on act 2's
        // first story, past its card (playlist.ts prevActIndex); play act 2 on from there.
        const card = Number(await player(p).getAttribute('data-index'))
        await swipeNextAct(p)
        await expect(player(p)).not.toHaveAttribute('data-item', 'act-2')
        const landed = await player(p).getAttribute('data-item')
        await swipePrevAct(p)
        await expect(player(p)).toHaveAttribute('data-index', String(card + 1))
        gestures.push(`swipe@act-2->${landed}->${await player(p).getAttribute('data-item')}`)
        return
      }
      // An act card moves on by itself: wait for that. A tap racing it would skip a page.
      if (/^act-/.test(item)) return
      if ((await player(p).getAttribute('data-waiting')) === 'true') {
        // An interactive page waits for the reader: answer it like one, then move on.
        const here = p.locator(`[data-page="${item}"]`)
        const option = here.getByRole('radio').first()
        const field = here.getByRole('textbox')
        if ((await option.count()) > 0) {
          await option.click()
          await expect(player(p)).not.toHaveAttribute('data-waiting')
          gestures.push(`answered@${item}`)
        } else if ((await field.count()) > 0) {
          // 3.3: the reader's own question (it is card C without agent data); Enter blurs.
          await field.first().fill('為什麼 CI 才會壞？')
          await field.first().press('Enter')
          gestures.push(`asked@${item}`)
        }
        await p.keyboard.press('ArrowRight')
      } else if (i % 2 === 0) await tapForward(p)
      else await p.keyboard.press('ArrowRight')
    })
    writeFileSync(join(dir, `${role}-stories.json`), JSON.stringify({ seen, gestures }, null, 2))
    expect(seen.length).toBeGreaterThan(5)
    // Every act is played, except act 2 without agent data (no card, no stories).
    const acts = role === 'no-agent' ? ['act-1', 'act-3'] : ['act-1', 'act-2', 'act-3']
    for (const act of acts) expect(seen).toContain(act)
    if (role === 'no-agent') expect(seen).not.toContain('act-2')
    if (role === 'full') expect(seen).toContain('agent-lineup')
    // 3.3 is every reader's page, and its question is what card C shows without agent data.
    expect(seen).toContain('bring-your-question')

    await expect(page.locator('main[data-route="cards"]')).toBeVisible()
    // The person's own main cards (no-agent and sparse have fewer), C first. Cards they would
    // get with an agent follow as locked previews: shown, never downloaded.
    await expect(page.locator('[data-testid^="card-"]').first()).toBeVisible()
    const ids = await page
      .locator('[data-testid^="card-"]:not([data-locked])')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(5)))
    const main = ['C', 'B', 'A'].filter((id) => ids.includes(id))
    expect(main.length, ids.join(',')).toBeGreaterThanOrEqual(role === 'no-agent' ? 1 : 2)
    for (const id of main) {
      await showCard(page, id)
      await downloadCard(page, id, dir, role)
    }
    await page.screenshot({ path: join(dir, `${role}-2-cards.png`) })
    if (ids.includes('B')) {
      await uploadAndDelete(page, backend)
      await page.screenshot({ path: join(dir, `${role}-3-me-deleted.png`) })
    } else {
      // The README card is the persona card: without one (no agent data) it is not offered
      // (cards/optin/upload.ts readmeFields).
      await expect(page.getByTestId('readme-optin')).toHaveCount(0)
    }
    expect(backend.events.length).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })
}

test('github-only: skip on F3 -> stories without act 2 -> own C, locked previews', async ({
  page,
}, info) => {
  test.setTimeout(180_000)
  const dir = evidenceDir('flow', slug(info.project.name))
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await mockBackend(page)
  await page.goto('/start')
  await page.getByRole('textbox', { name: flowCopy.githubTitle.text }).fill('octo-cat')
  await expect(page.locator('[data-confirm-card]')).toBeVisible()
  await page.getByRole('button', { name: flowCopy.next.text, exact: true }).click()
  await page.locator('[data-agent="terminal"]').click()
  await page.getByRole('button', { name: flowCopy.promptSkip.text }).click()
  await page
    .locator('[data-sheet="skip"]')
    .getByRole('button', { name: flowCopy.skipConfirm.text })
    .click()
  await expect(page).toHaveURL(/\/story/)
  await expect(player(page)).toBeVisible({ timeout: 15_000 })

  const seen = await playToCards(page, async (p, item) => {
    if (/^act-/.test(item)) return
    if ((await player(p).getAttribute('data-waiting')) === 'true') {
      const here = p.locator(`[data-page="${item}"]`)
      const option = here.getByRole('radio').first()
      const field = here.getByRole('textbox')
      if ((await option.count()) > 0) await option.click()
      else if ((await field.count()) > 0) {
        await field.first().fill('為什麼答案越多，問題也越多？')
        await field.first().press('Enter')
      }
    }
    await p.keyboard.press('ArrowRight')
  })
  expect(seen).toContain('open-source')
  expect(seen).not.toContain('act-2')
  expect(seen).toContain('bring-your-question')

  await expect(page.locator('main[data-route="cards"]')).toBeVisible()
  await expect(page.locator('[data-testid="card-C"]:not([data-locked])')).toBeVisible()
  await showCard(page, 'C')
  await downloadCard(page, 'C', dir, 'github-only')
  // B, A and the Leak card are samples under a lock: no share, no download.
  await expect(page.locator('[data-locked]')).toHaveCount(3)
  await showCard(page, 'B')
  await expect(page.getByTestId('locked-hint')).toHaveText(cardsCopy.lockedBody.text)
  await expect(page.getByTestId('download')).toHaveCount(0)
  await page.screenshot({ path: join(dir, 'github-only-cards.png') })
  expect(errors).toEqual([])
})
