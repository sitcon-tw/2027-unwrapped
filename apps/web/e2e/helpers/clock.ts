// Story time under Playwright's page clock, independent of machine speed.
//
// - page.clock.install() alone does not stop time: the fake clock keeps running in real time
//   until pauseAt(). freezeClock() installs and pauses before the first navigation.
// - clock.runFor(ms) fires every requestAnimationFrame on the way (one per 16 ms), and each
//   frame renders the WebGL universe; on SwiftShader under load, runFor(10_000) can take a
//   minute. The story clock adds at most 100 ms per frame (MAX_FRAME_MS), so advance() moves
//   story time in 50 ms jumps instead: about 3x fewer frames, same story time.
import type { Page } from '@playwright/test'

export const FROZEN_AT = new Date('2026-12-31T12:00:00+08:00').getTime()

/** Install the page clock and hold it still: only advance()/runFor() move time. */
export async function freezeClock(page: Page): Promise<void> {
  await page.clock.install({ time: FROZEN_AT })
  await page.clock.pauseAt(FROZEN_AT + 1000)
}

/**
 * Install a clock that runs in real time (for the entry flow); the returned function pauses it.
 * The fake clock can run ahead of the wall clock (it also jumps on navigations), so the pause
 * point is a minute past the real elapsed time: one jump that fires each due timer once.
 */
export async function installRunningClock(page: Page): Promise<() => Promise<void>> {
  const realStart = Date.now()
  await page.clock.install({ time: FROZEN_AT })
  return async () => {
    await page.clock.pauseAt(FROZEN_AT + (Date.now() - realStart) + 60_000)
  }
}

const JUMP_MS = 50

/** Move story time forward by `ms` in 50 ms frames. */
export async function advance(page: Page, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= JUMP_MS) {
    await page.clock.fastForward(Math.min(JUMP_MS, left))
  }
}
