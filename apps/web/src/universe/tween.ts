import type { UniverseScene } from '@unwrapped/model'

import { universe as universeMotion } from '@/styles/motion'

import { cubicBezier } from './ease'
import { type FrameState, lerpState, resolveScene } from './state'

const easeMove = cubicBezier(universeMotion.story.ease)

/** Default scene tween, from the motion tokens (duration.scene, ease.move). */
export const DEFAULT_SCENE_DURATION: number = universeMotion.story.duration

/**
 * Tween between frame states. Calling `to()` mid-flight starts from the state
 * currently on screen, so a quick second call never snaps back or jumps.
 */
export class SceneTween {
  private from: FrameState
  private target: FrameState
  private start = 0
  private duration = 0
  private readonly ease: (t: number) => number

  constructor(initial: FrameState, ease: (t: number) => number = easeMove) {
    this.from = initial
    this.target = initial
    this.ease = ease
  }

  /** Start a tween towards `scene` at time `now` (ms). duration <= 0 jumps. */
  to(scene: UniverseScene | FrameState, duration: number, now: number): void {
    const next = 'camera' in scene && 'nebulae' in scene ? scene : resolveScene(scene)
    this.from = this.at(now)
    this.target = next
    this.start = now
    this.duration = Math.max(0, duration)
  }

  /** Jump without tweening. */
  jump(scene: UniverseScene | FrameState): void {
    const next = 'camera' in scene && 'nebulae' in scene ? scene : resolveScene(scene)
    this.from = next
    this.target = next
    this.duration = 0
  }

  progress(now: number): number {
    if (this.duration <= 0) return 1
    return Math.min(1, Math.max(0, (now - this.start) / this.duration))
  }

  done(now: number): boolean {
    return this.progress(now) >= 1
  }

  at(now: number): FrameState {
    const p = this.progress(now)
    if (p >= 1) return this.target
    return lerpState(this.from, this.target, this.ease(p))
  }

  get targetState(): FrameState {
    return this.target
  }
}
