/**
 * Thin adapter to the app-wide universe host (C1: apps/web/src/universe/host.tsx,
 * mounted once in root-route; the universe never remounts across the app).
 *
 * TODO(C1 merge): replace the body of `useAppUniverse` with
 *   `import { useUniverse } from '@/universe/host'` and `return useUniverse()`.
 * Then StoryPage stops mounting its own fallback canvas (see story-page.tsx),
 * and use-universe.ts can be deleted. The interface below is the one the
 * coordinator specified for `useUniverse()`.
 */
import type { UniverseScene } from '@unwrapped/model'

import type { DimRect } from '@/universe'
import type { SceneBody, ScreenRect } from '@/universe/renderer'

export interface AppUniverse {
  ready: boolean
  setScene(scene: UniverseScene, opts?: { duration?: number }): void
  setLitRatio(ratio: number): void
  setDimRects(rects: readonly DimRect[]): void
  /** Viewport CSS px. (C2a's renderer method takes a SceneBody; reconcile at merge.) */
  bodyScreenRect(body: SceneBody): ScreenRect | null
  renderOffscreen(scene: UniverseScene, width: number, height: number): Promise<ImageBitmap>
  pause(): void
  resume(): void
}

/** The root universe host, or null until C1's host.tsx lands on this branch. */
export function useAppUniverse(): AppUniverse | null {
  return null
}
