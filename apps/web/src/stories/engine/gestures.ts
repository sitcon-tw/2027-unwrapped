/**
 * Gesture thresholds and the pure classifiers behind the player's pointer
 * handling. Values follow PLAN-impl §2.3-3 (zuck.js / react-insta-stories
 * behaviour, iOS edge-swipe and Spotify lessons).
 */

export const gesture = {
  /** A press released within this is a tap. */
  tapMaxMs: 250,
  /** Holding this long pauses. */
  holdPauseMs: 200,
  /** Holding this long hides the chrome. */
  holdHideUiMs: 600,
  /** Movement before a press becomes a drag and an axis locks. */
  slopPx: 10,
  /** Swipe-down distance that closes the player. */
  dismissPx: 120,
  /** A fast flick (px/ms) closes or switches acts regardless of distance. */
  flickVelocity: 0.5,
  /** Horizontal travel, as a share of the width, that switches acts. */
  actSwipeShare: 0.25,
  /** Horizontal swipes starting this close to a side edge belong to the OS (iOS back). */
  edgePx: 20,
  /** Top and bottom bands reserved for the chrome: taps there never navigate. */
  chromeBandPx: 80,
  /** Left share of the width that means "back". */
  backShare: 1 / 3,
} as const

export type Axis = 'none' | 'dismiss' | 'swipe' | 'ignored'

/** Decide which way a drag locks once it leaves the slop radius. */
export function lockAxis(dx: number, dy: number, startX: number, width: number): Axis | null {
  if (Math.hypot(dx, dy) < gesture.slopPx) return null
  if (Math.abs(dy) >= Math.abs(dx)) return dy > 0 ? 'dismiss' : 'ignored'
  const fromEdge = startX < gesture.edgePx || startX > width - gesture.edgePx
  return fromEdge ? 'ignored' : 'swipe'
}

export type TapZone = 'back' | 'forward' | 'chrome'

export function tapZone(x: number, y: number, width: number, height: number): TapZone {
  if (y < gesture.chromeBandPx || y > height - gesture.chromeBandPx) return 'chrome'
  return x < width * gesture.backShare ? 'back' : 'forward'
}

export function shouldDismiss(dy: number, vy: number): boolean {
  return dy > gesture.dismissPx || (dy > gesture.slopPx && vy > gesture.flickVelocity)
}

/** -1 = previous act (swipe right), 1 = next act (swipe left), 0 = spring back. */
export function swipeOutcome(dx: number, vx: number, width: number): -1 | 0 | 1 {
  const far = Math.abs(dx) > width * gesture.actSwipeShare
  const flick = Math.abs(vx) > gesture.flickVelocity && Math.abs(dx) > gesture.slopPx
  if (!far && !flick) return 0
  return dx < 0 ? 1 : -1
}

/** Dismiss drag: the player follows y and shrinks 1 → scale.dismissTo over one screen. */
export function dismissScale(dy: number, height: number, minScale: number): number {
  const t = Math.min(Math.max(dy / Math.max(height, 1), 0), 1)
  return 1 - t * (1 - minScale)
}

/** Elements that keep their own pointer behaviour: taps on them never navigate. */
export const OWN_POINTER_SELECTOR =
  'button, a, input, textarea, select, label, [role="button"], [role="radio"], [role="checkbox"], [contenteditable="true"], [data-no-tap]'

export function isTextEntry(el: Element | null): boolean {
  if (!el) return false
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) {
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(
      el.type,
    )
  }
  return el instanceof HTMLElement && el.isContentEditable === true
}

/** Release velocity looks only at movement this recent (ms). */
export const VELOCITY_WINDOW_MS = 100

export interface PointerSample {
  x: number
  y: number
  t: number
}

/**
 * Keeps the samples needed for a release velocity: the newest point plus
 * anything within VELOCITY_WINDOW_MS of it (one older point is kept as the
 * window's start so a slow, sparse stream still has two samples).
 */
export function pushSample(samples: PointerSample[], sample: PointerSample): void {
  samples.push(sample)
  while (samples.length > 2 && sample.t - samples[1]!.t > VELOCITY_WINDOW_MS) samples.shift()
}

/**
 * Velocity (px/ms) at release, like native sheets and stories: measured only
 * over the last VELOCITY_WINDOW_MS of movement, and 0 when the finger has been
 * still longer than that. A fast drag, a pause, then a release is not a flick.
 */
export function releaseVelocity(
  samples: readonly PointerSample[],
  upT: number,
): { vx: number; vy: number } {
  const last = samples[samples.length - 1]
  if (!last || upT - last.t > VELOCITY_WINDOW_MS) return { vx: 0, vy: 0 }
  const from = samples.find((s) => upT - s.t <= VELOCITY_WINDOW_MS) ?? last
  const start = from === last ? samples[samples.length - 2] : from
  if (!start || last.t <= start.t) return { vx: 0, vy: 0 }
  const dt = last.t - start.t
  return { vx: (last.x - start.x) / dt, vy: (last.y - start.y) / dt }
}
