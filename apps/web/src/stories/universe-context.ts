/**
 * The persistent universe as stories may touch it.
 *
 * `StoryProps` carries no renderer: the player owns scene changes between
 * stories. A few stories still need the universe while they play (story 1.2
 * lights commit particles in step with its count-up, 1.3 puts labels next to
 * planets). StoryPage provides this narrow handle; anywhere else (tests, the
 * lab player, card export) there is none and `useStoryUniverse()` is null, so
 * every caller must work without it.
 *
 * Rules for stories (C2a, C2b, C3, C4 reuse this):
 * - Only call the setters while `props.active` is true. The pre-mounted next
 *   story must not change the scene that is on screen.
 * - Drive per-frame values from `progress` (e.g. `progress.on('change')`),
 *   never from a timer, so pausing freezes the universe with the page.
 * - `setScene` is for an in-story beat (storyboard: "第二段時…"), not for the
 *   story's own scene, which the player already sets from `scene(vm)`.
 */
import type { UniverseScene } from '@unwrapped/model'
import { createContext, useContext } from 'react'

import type { DimRect } from '@/universe'
import type { SceneBody, ScreenRect } from '@/universe/renderer'

export type { SceneBody, ScreenRect }

export interface StoryUniverse {
  /** Lit fraction of commit particles, 0..1, applied at once (cleared by the next scene). */
  setLitRatio(ratio: number): void
  /**
   * Where a body sits once the current scene tween lands: a box in CSS px
   * relative to the viewport (origin top-left). Null when the body is absent.
   */
  bodyScreenRect(body: SceneBody): ScreenRect | null
  /** Regions (fractions of the frame) to dim under text; up to four. */
  setDimRects(rects: readonly DimRect[]): void
  /** Tween to an in-story beat of the current scene. */
  setScene(scene: UniverseScene, opts: { duration: number }): void
}

const StoryUniverseContext = createContext<StoryUniverse | null>(null)

export const StoryUniverseProvider = StoryUniverseContext.Provider

/** The universe handle, or null when the story plays without one. */
export function useStoryUniverse(): StoryUniverse | null {
  return useContext(StoryUniverseContext)
}
