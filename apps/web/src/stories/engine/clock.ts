/**
 * The story clock. Time comes only from requestAnimationFrame timestamps:
 * each frame adds the delta since the previous frame, capped at
 * `MAX_FRAME_MS`, so a frozen tab, a debugger pause or a background tab never
 * makes the player skip stories. Nothing here listens to CSS animation events
 * (PLAN-impl §2.3-3; Spotify's 2021 skip bug).
 *
 * The clock is plain JS so it can be driven by fake timestamps in tests. The
 * player owns one and feeds it from a rAF loop.
 */
import { type TimelineSpec, timelineAt } from './timeline'

/** Longest delta a single frame may contribute. */
export const MAX_FRAME_MS = 100

/** Why the clock is held. Playback runs only when no reason is set. */
export type PauseReason =
  | 'user' // pause button or space
  | 'hold' // long press
  | 'drag' // a swipe in progress
  | 'hidden' // document hidden
  | 'focus' // an input has focus
  | 'error' // story failed; the player is moving on
  | 'story' // the story on screen holds itself (StoryProps.hold)
  | 'share' // the share sheet (or the long-press save sheet) is open

export interface ClockListener {
  /** Every frame while the item is loaded (also on pause, with the held value). */
  progress(value: number): void
  /** Once per item, when the timeline completes. */
  complete(): void
}

export class StoryClock {
  private spec: TimelineSpec = { kind: 'timed', durationMs: 1 }
  private elapsed = 0
  private doneAt: number | null = null
  private lastTs: number | null = null
  private completed = false
  private readonly reasons = new Set<PauseReason>()

  private listener: ClockListener

  constructor(listener: ClockListener = { progress: () => {}, complete: () => {} }) {
    this.listener = listener
  }

  /** Swap the listener (the player connects once it has mounted). */
  connect(listener: ClockListener): void {
    this.listener = listener
  }

  /** Start a new item at elapsed 0. */
  load(spec: TimelineSpec): void {
    this.spec = spec
    this.elapsed = 0
    this.doneAt = null
    this.completed = false
    this.lastTs = null
    this.listener.progress(0)
  }

  /** Restart the current item (tap back on the first story). */
  restart(): void {
    this.load(this.spec)
  }

  /** Interactive item answered: start the reveal phase now. */
  markInteractiveDone(): void {
    if (this.spec.kind !== 'interactive' || this.doneAt !== null) return
    this.doneAt = this.elapsed
  }

  get waitingForAnswer(): boolean {
    return this.spec.kind === 'interactive' && this.doneAt === null
  }

  get elapsedMs(): number {
    return this.elapsed
  }

  get paused(): boolean {
    return this.reasons.size > 0
  }

  has(reason: PauseReason): boolean {
    return this.reasons.has(reason)
  }

  pause(reason: PauseReason): void {
    this.reasons.add(reason)
    this.lastTs = null
  }

  resume(reason: PauseReason): void {
    this.reasons.delete(reason)
    // The next frame only re-anchors the timestamp: no time passes across a pause.
    this.lastTs = null
  }

  /** Feed one rAF timestamp (ms). */
  tick(timestamp: number): void {
    if (this.paused || this.completed) {
      this.lastTs = null
      return
    }
    const dt =
      this.lastTs === null ? 0 : Math.min(Math.max(timestamp - this.lastTs, 0), MAX_FRAME_MS)
    this.lastTs = timestamp
    this.elapsed += dt
    const state = timelineAt(this.spec, this.elapsed, this.doneAt)
    this.listener.progress(state.progress)
    if (state.complete) {
      this.completed = true
      this.listener.complete()
    }
  }
}
