import { ZONE_DIM } from '@/stories/common'
import type { DimRect } from '@/universe'

/**
 * Act 2's dimming under text (V1-9). Act 2's universe is the brightest of the three (the
 * planet sits in the middle, close up), so the shared zone strengths (0.5–0.6) left the light
 * labels (cream-faint axis names in 2.5, notes in 2.6) on top of lit halftone dots. Under act 2
 * text the universe dims at full strength; measured >= 4.5:1 for every text run by pixel
 * sampling (e2e p2a-contrast).
 */
/** The shader feathers each rect's edge over 0.035 of the frame: start the dim that much earlier. */
const FEATHER = 0.04

/** A zone at full strength, grown by the feather above and below so text near its edge is dim too. */
const full = (r: DimRect): DimRect => ({
  x: r.x,
  y: Math.max(0, r.y - FEATHER),
  width: r.width,
  height: r.height + 2 * FEATHER,
  strength: 1,
})

export const ACT2_DIM = {
  z1: full(ZONE_DIM.z1),
  z2: full(ZONE_DIM.z2),
  z3: full(ZONE_DIM.z3),
  z4: full(ZONE_DIM.z4),
} as const satisfies Record<string, DimRect>
