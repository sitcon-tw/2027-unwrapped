// The A4a scoring rule shared by places.json and relationship.json:
//   s(x) = clamp((x - lo) / (hi - lo), 0, 1)              (lo > hi: smaller is stronger)
//   strength = round(1000 × Σ weight × s / Σ weight)       (0 if any gate fails)
//   pick the highest strength; ties by priority ascending; below minStrength -> none.

import type { Gate, RuleType, Scale } from './data'
import { clamp } from './util'

export type Features = Record<string, number>

const passes = (g: Gate, f: Features): boolean => {
  const x = f[g.feature] ?? 0
  switch (g.op) {
    case '>=':
      return x >= g.value
    case '>':
      return x > g.value
    case '<=':
      return x <= g.value
    case '<':
      return x < g.value
    default:
      return false
  }
}

export const scale = (x: number, lo: number, hi: number): number =>
  hi === lo ? (x >= hi ? 1 : 0) : clamp((x - lo) / (hi - lo), 0, 1)

export function strength(type: { gates: Gate[]; scales: Scale[] }, f: Features): number {
  if (!type.gates.every((g) => passes(g, f))) return 0
  let num = 0
  let den = 0
  for (const s of type.scales) {
    num += s.weight * scale(f[s.feature] ?? 0, s.lo, s.hi)
    den += s.weight
  }
  return den > 0 ? Math.round((1000 * num) / den) : 0
}

/** Best type by strength (ties: priority ascending), or null below minStrength. */
export function pick(
  types: readonly RuleType[],
  f: Features,
  minStrength: number,
): { type: RuleType; strength: number } | null {
  let best: { type: RuleType; strength: number } | null = null
  for (const type of types) {
    const s = strength(type, f)
    if (!best || s > best.strength || (s === best.strength && type.priority < best.type.priority))
      best = { type, strength: s }
  }
  return best && best.strength >= minStrength ? best : null
}
