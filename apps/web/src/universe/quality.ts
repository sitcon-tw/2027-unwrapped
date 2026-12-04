/** Quality tiers: 0 = full, each step coarsens the grid and halves the particles. */
export interface QualityTier {
  /** Halftone cells across the short side. */
  cellsAcross: number
  /** Internal render scale of the halftone pass (spec: 0.5..0.75). */
  internalScale: number
  /** Particle instances drawn at most; commits beyond it aggregate. */
  particleCap: number
}

export const QUALITY_TIERS: readonly QualityTier[] = [
  { cellsAcross: 64, internalScale: 0.75, particleCap: 5000 },
  { cellsAcross: 48, internalScale: 0.6, particleCap: 2500 },
  { cellsAcross: 36, internalScale: 0.5, particleCap: 1250 },
]

/** Spec: measure the first 60 frames; average over 20ms drops one tier. */
export const QUALITY_WINDOW = 60
export const QUALITY_BUDGET_MS = 20
/** Deltas longer than this are stalls, not frames. */
export const STALL_MS = 1000

/**
 * Watches frame times. After each window of 60 frames whose mean is over budget
 * it steps one tier down and measures again; a window within budget settles it.
 */
export class QualityGovernor {
  tier: number
  private samples: number[] = []
  private settled = false

  constructor(initialTier = 0) {
    this.tier = Math.min(QUALITY_TIERS.length - 1, Math.max(0, initialTier))
  }

  get current(): QualityTier {
    return QUALITY_TIERS[this.tier]!
  }

  /** Feed one frame delta in ms. Returns true when the tier changed. */
  sample(deltaMs: number): boolean {
    if (this.settled) return false
    // Ignore one-off stalls (a long GC, a backgrounded tab that kept its rAF). The
    // loop restarts its clock after pause() and visibilitychange, so those never get here.
    if (!(deltaMs > 0) || deltaMs > STALL_MS) return false
    this.samples.push(deltaMs)
    const total = this.samples.reduce((a, b) => a + b, 0)
    // Once the window has used more than 60 x 20ms, its mean is over budget whatever
    // the remaining frames do: decide now instead of waiting seconds on a slow device.
    const overBudget = total > QUALITY_WINDOW * QUALITY_BUDGET_MS
    if (this.samples.length < QUALITY_WINDOW && !overBudget) return false
    this.samples = []
    if (overBudget && this.tier < QUALITY_TIERS.length - 1) {
      this.tier += 1
      return true
    }
    this.settled = true
    return false
  }

  /** Drop the half-filled window, e.g. after a pause. */
  resetWindow(): void {
    this.samples = []
  }
}
