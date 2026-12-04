/** Frame-time report from {@link measureFrames}. */
export interface FrameReport {
  /** rAF callbacks observed. */
  frames: number
  durationMs: number
  meanMs: number
  p95Ms: number
  maxMs: number
  /** Frames whose delta exceeded 1.5 × the display's refresh interval. */
  dropped: number
  /** Estimated refresh interval (median delta, at most 1000/60). */
  refreshMs: number
}

/**
 * Measure real frame pacing on a device: watches requestAnimationFrame for
 * `durationMs` while `step(elapsedMs)` drives whatever should be animating
 * (scene switches). Used by /lab/universe?measure=1 for G4's on-device run,
 * where a desktop trace cannot see the GPU.
 */
export function measureFrames(
  durationMs: number,
  step?: (elapsedMs: number) => void,
): Promise<FrameReport> {
  return new Promise((resolve) => {
    const deltas: number[] = []
    let start = 0
    let last = 0
    const frame = (ts: number) => {
      if (!start) start = ts
      else deltas.push(ts - last)
      last = ts
      const elapsed = ts - start
      step?.(elapsed)
      if (elapsed < durationMs) {
        requestAnimationFrame(frame)
        return
      }
      resolve(summarize(deltas, elapsed))
    }
    requestAnimationFrame(frame)
  })
}

export function summarize(deltas: readonly number[], durationMs: number): FrameReport {
  const sorted = [...deltas].sort((a, b) => a - b)
  const n = sorted.length
  const mean = n ? sorted.reduce((a, b) => a + b, 0) / n : 0
  const median = n ? sorted[Math.floor(n / 2)]! : 1000 / 60
  const refreshMs = Math.min(1000 / 60, median)
  const round = (v: number) => Math.round(v * 100) / 100
  return {
    frames: n,
    durationMs: round(durationMs),
    meanMs: round(mean),
    p95Ms: round(n ? sorted[Math.min(n - 1, Math.floor(n * 0.95))]! : 0),
    maxMs: round(n ? sorted[n - 1]! : 0),
    dropped: deltas.filter((d) => d > refreshMs * 1.5).length,
    refreshMs: round(refreshMs),
  }
}
