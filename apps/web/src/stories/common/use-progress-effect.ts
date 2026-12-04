import type { MotionValue } from 'motion/react'
import { useEffect, useRef } from 'react'

/**
 * Run `onFrame(p)` with the story's progress while `enabled` (the story is
 * active), once right away and then on every change. For side effects that
 * must follow the engine's clock, such as lighting universe particles; it
 * never keeps time of its own, so a paused story freezes them too.
 */
export function useProgressEffect(
  progress: MotionValue<number>,
  enabled: boolean,
  onFrame: (p: number) => void,
): void {
  const callback = useRef(onFrame)
  useEffect(() => {
    callback.current = onFrame
  })
  useEffect(() => {
    if (!enabled) return
    callback.current(progress.get())
    return progress.on('change', (p) => callback.current(p))
  }, [progress, enabled])
}
