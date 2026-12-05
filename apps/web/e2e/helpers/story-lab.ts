import { writeFileSync } from 'node:fs'

import type { Page } from '@playwright/test'

/** available() of every story under a fixture, read from the /story lab. */
export async function labAvailability(page: Page, role: string): Promise<Record<string, boolean>> {
  await page.goto(`/story?fixture=${role}&story=none`)
  await page.waitForFunction(() => window.__storyLab !== undefined)
  return page.evaluate(() => window.__storyLab!.available)
}

/** Render a story's shareFrame() through the lab template and write the PNG. */
export async function saveSharePng(
  page: Page,
  story: string,
  size: '9x16' | '4x5',
  path: string,
): Promise<void> {
  const url = await page.evaluate(([id, s]) => window.__storyLab!.sharePng(id, s), [
    story,
    size,
  ] as const)
  writeFileSync(path, Buffer.from(url.replace(/^data:image\/png;base64,/, ''), 'base64'))
}
