import { expect, type Page } from '@playwright/test'

/*
 * F2 範圍, the first page of /start: tick the parts of the year to open and go on. Specs that
 * walk the whole flow start here; a link straight to a step (`/start?step=paste`) picks that
 * step's part by itself.
 */
export type Scope = 'github' | 'local' | 'web'

export async function chooseScopes(page: Page, scopes: readonly Scope[]) {
  await expect(page.locator('[data-step="scope"]')).toBeVisible()
  for (const s of scopes) {
    const card = page.locator(`[data-scope="${s}"]`)
    if ((await card.getAttribute('aria-checked')) !== 'true') await card.click()
    await expect(card).toHaveAttribute('aria-checked', 'true')
  }
  await page.locator('[data-scope-start]').click()
}

/** The trade-off sheet for a second-best path: confirm it (go that way) or cancel (go back). */
export function tradeoffSheet(page: Page, kind: string) {
  const sheet = page.locator(`[data-sheet="tradeoff"][data-tradeoff="${kind}"]`)
  return {
    sheet,
    confirm: () => sheet.locator('[data-tradeoff-confirm]').click(),
    cancel: () => sheet.locator('[data-tradeoff-cancel]').click(),
  }
}
