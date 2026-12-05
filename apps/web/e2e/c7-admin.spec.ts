import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Route, test } from '@playwright/test'
import { optinCopy } from '@unwrapped/content/copy/optin'

import { API, mockWorld } from './c1-mocks'

/*
 * C7 /admin/questions: token in memory only, one question at a time, A approves, R rejects.
 * The iPhone 15 recording goes to <worktree>/evidence/C7/admin-*.webm.
 */
const out = join(import.meta.dirname, '..', '..', '..', 'evidence', 'C7')
const c = optinCopy
const TOKEN = 'staff-token-for-e2e-0123456789'

test.use({ video: { mode: 'on', size: { width: 390, height: 844 } } })

test.afterEach(async ({ page }, info) => {
  const video = page.video()
  await page.close()
  if (!video || !info.project.name.startsWith('iPhone')) return
  mkdirSync(out, { recursive: true })
  const slug = info.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  await video.saveAs(join(out, `admin-${slug}.webm`))
})

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE',
  'access-control-allow-headers': 'content-type, authorization',
}

async function reply(route: Route, status: number, body?: unknown) {
  if (route.request().method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: CORS })
    return
  }
  await route.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
    body: body === undefined ? '' : JSON.stringify(body),
  })
}

const PENDING = [
  { id: 'pendingq0001', text: '為什麼答案越多，問題也越多？' },
  { id: 'pendingq0002', text: '<script>alert(1)</script> 這樣會被執行嗎？' },
  { id: 'pendingq0003', text: '如果 agent 寫的 code 有 bug，算誰的？' },
].map((q) => ({ ...q, source: 'story', status: 'pending', created_at: '2027-01-02T03:04:05Z' }))

test('moderate with the keyboard', async ({ page }) => {
  await mockWorld(page)
  const decisions: string[] = []
  let pending = [...PENDING]
  await page.route(`${API}/v1/admin/questions**`, async (route) => {
    const req = route.request()
    if (req.method() !== 'OPTIONS' && req.headers().authorization !== `Bearer ${TOKEN}`) {
      await reply(route, 401, { type: 'about:blank', title: 'Unauthorized', status: 401 })
      return
    }
    const m = /\/v1\/admin\/questions\/([^/]+)\/(approve|reject)$/.exec(new URL(req.url()).pathname)
    if (m) {
      if (req.method() === 'POST') {
        decisions.push(`${m[2]}:${m[1]}`)
        pending = pending.filter((q) => q.id !== m[1])
      }
      await reply(route, 204)
      return
    }
    expect(new URL(req.url()).searchParams.get('status')).toBe('pending')
    await reply(route, 200, { items: pending, next_cursor: null, total: pending.length })
  })

  await page.goto('/admin/questions')
  const field = page.getByLabel(c.adminTokenLabel.text)
  await expect(field).toHaveAttribute('type', 'password')

  // A wrong token stays on the token field.
  await field.fill('wrong')
  await page.getByRole('button', { name: c.adminEnter.text }).click()
  await expect(page.getByText(c.adminWrongToken.text)).toBeVisible()

  await field.fill(TOKEN)
  await page.getByRole('button', { name: c.adminEnter.text }).click()
  await expect(page.getByText(c.adminPending.text.replace('{count}', '3'))).toBeVisible()
  await expect(page.locator('[data-admin-question="pendingq0001"]')).toBeVisible()
  await page.screenshot({ path: join(out, `admin-queue-${test.info().project.name}.png`) })

  await page.keyboard.press('a')
  await expect(page.locator('[data-admin-question="pendingq0002"]')).toBeVisible()
  // Untrusted text is text, not markup.
  await expect(page.locator('[data-admin-question="pendingq0002"]')).toContainText('<script>')
  await expect(page.locator('[data-admin-question] script')).toHaveCount(0)
  await page.keyboard.press('r')
  await expect(page.getByText(c.adminPending.text.replace('{count}', '1'))).toBeVisible()
  await page.getByRole('button', { name: c.adminApprove.text }).click()
  await expect(page.getByText(c.adminEmpty.text)).toBeVisible()
  await expect(page.getByText(c.adminPending.text.replace('{count}', '0'))).toBeVisible()

  await expect
    .poll(() => decisions)
    .toEqual(['approve:pendingq0001', 'reject:pendingq0002', 'approve:pendingq0003'])

  // The token was never written anywhere but memory.
  const leaked = await page.evaluate(
    (t) =>
      JSON.stringify({ ...localStorage, ...sessionStorage }).includes(t) ||
      location.href.includes(t) ||
      document.cookie.includes(t),
    TOKEN,
  )
  expect(leaked).toBe(false)

  // A reload forgets it.
  await page.reload()
  await expect(page.getByLabel(c.adminTokenLabel.text)).toHaveValue('')
  await expect(page.getByText(c.adminPending.text.replace('{count}', '0'))).toHaveCount(0)
})
