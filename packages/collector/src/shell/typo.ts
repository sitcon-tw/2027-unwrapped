import { COMMON_COMMANDS, commandId } from '../dicts'

/** Optimal string alignment distance (Levenshtein plus adjacent transposition), capped. */
export function osaDistance(a: string, b: string, cap = 3): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1
  const d: number[][] = []
  for (let i = 0; i <= a.length; i++) d.push([i])
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, d[i - 2]![j - 2]! + 1)
      d[i]![j] = v
    }
  }
  return d[a.length]![b.length]!
}

/** Names that are almost always user aliases, never counted as typos. */
export const COMMON_ALIASES = new Set([
  'l',
  'll',
  'la',
  'lla',
  'lt',
  'lsa',
  'g',
  'gs',
  'gc',
  'gp',
  'gd',
  'ga',
  'gco',
  'k',
  'v',
  'n',
  'py',
  'ipy',
  'dc',
  'dk',
  'tf',
  'md',
  'rd',
  'cls',
  'c',
  'e',
  'x',
  'q',
])

const NAME = /^[A-Za-z][A-Za-z0-9._+-]{0,23}$/

/**
 * The command a typo was meant to be (commands.json id), or undefined. A typo is a name that is
 * not in the dictionary, not a known executable or alias, and within OSA distance 2 (1 for names
 * of up to 3 characters) of one of the 200 most common commands. Ties go to the more common one.
 */
export function intendedCommand(typed: string, known: ReadonlySet<string>): number | undefined {
  if (typed.length < 2 || !NAME.test(typed)) return undefined
  if (commandId(typed) !== undefined || known.has(typed) || COMMON_ALIASES.has(typed))
    return undefined
  const max = typed.length <= 3 ? 1 : 2
  let best: { id: number; dist: number } | undefined
  for (const c of COMMON_COMMANDS) {
    if (c.name.length < 2) continue
    const dist = osaDistance(typed, c.name, max)
    if (dist <= max && (!best || dist < best.dist)) best = { id: c.id, dist }
  }
  return best?.id
}
