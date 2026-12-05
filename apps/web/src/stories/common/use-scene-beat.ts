import type { UniverseScene } from '@unwrapped/model'
import type { MotionValue } from 'motion/react'
import { useRef } from 'react'

import { useStoryUniverse } from '@/stories/universe-context'
import { duration } from '@/styles/motion'

import { useProgressEffect } from './use-progress-effect'

/**
 * An in-story universe beat (storyboard "第二段時…"): once `progress` passes
 * `at`, tween to `after()`; back below it, tween back to `before()`. Follows
 * the engine's clock only, and runs only while `enabled` (the story is
 * active). The first frame below `at` changes nothing: the player has already
 * set the story's own scene.
 */
export function useSceneBeat(
  progress: MotionValue<number>,
  enabled: boolean,
  at: number,
  before: () => UniverseScene,
  after: () => UniverseScene,
  ms: number = duration.scene,
): void {
  const universe = useStoryUniverse()
  const passed = useRef<boolean | null>(null)
  useProgressEffect(progress, enabled && universe !== null, (p) => {
    const on = p >= at
    if (passed.current === on || !universe) return
    if (passed.current !== null || on) universe.setScene(on ? after() : before(), { duration: ms })
    passed.current = on
  })
}
