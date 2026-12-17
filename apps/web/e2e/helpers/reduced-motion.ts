import type { BrowserContext, Page } from '@playwright/test'

/**
 * The app ignores the system `prefers-reduced-motion` preference, so emulating it does
 * nothing. This forces the app's own reduced-motion override instead. Call before navigating.
 */
export async function forceReducedMotion(target: Page | BrowserContext): Promise<void> {
  await target.addInitScript(() => {
    window.__reducedMotion = true
  })
}
