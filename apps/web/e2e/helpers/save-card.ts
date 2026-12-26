import { readFileSync } from 'node:fs'

import { expect, type Page } from '@playwright/test'

/**
 * The PNG the save button on /cards hands over once `press` presses it: a download, or on iOS
 * (where a download would land in Files, not Photos) the share sheet. The test browsers have no
 * share sheet, so there the page falls back to the image to long-press.
 */
export async function savedCard(page: Page, press: () => Promise<void>): Promise<Buffer> {
  if (await page.evaluate(() => /iPhone/.test(navigator.userAgent))) {
    await press()
    const image = page.locator('[data-saved-image]')
    await expect(image).toBeVisible()
    const bytes = await image.evaluate(async (el: HTMLImageElement) =>
      Array.from(new Uint8Array(await (await fetch(el.src)).arrayBuffer())),
    )
    return Buffer.from(bytes)
  }
  const [download] = await Promise.all([page.waitForEvent('download'), press()])
  return readFileSync(await download.path())
}
