// F and J axis levels (rubric persona-axes.md) and their permille values for semantic key 6.
// This table is the only place the mapping lives.

export const AXIS_LEVELS = {
  feeling: {
    F_STRONG_M: 100,
    F_LEAN_M: 300,
    F_MIXED: 500,
    F_LEAN_F: 700,
    F_STRONG_F: 900,
  },
  judging: {
    J_STRONG_I: 100,
    J_LEAN_I: 300,
    J_MIXED: 500,
    J_LEAN_J: 700,
    J_STRONG_J: 900,
  },
} as const

export type Axis = keyof typeof AXIS_LEVELS

export const AXIS_CODES: Record<Axis, string[]> = {
  feeling: Object.keys(AXIS_LEVELS.feeling),
  judging: Object.keys(AXIS_LEVELS.judging),
}

/** Permille for an axis code, or undefined when the code is not on that axis. */
export function axisPermille(axis: Axis, code: unknown): number | undefined {
  if (typeof code !== 'string') return undefined
  return (AXIS_LEVELS[axis] as Record<string, number>)[code]
}

/** Axis of a canary code (by prefix). */
export const axisOf = (code: string): Axis => (code.startsWith('F_') ? 'feeling' : 'judging')
