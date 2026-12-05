import { COMMON_COMMANDS, commandId } from '../dicts'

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

/**
 * Closed typo vocabulary, generated from the dictionary alone: for each of the 200 most common
 * commands, every string one slip away by swapping two adjacent characters (gti, sl, claer),
 * dropping one character (gt, mkdr) or doubling one (gitt). Variants that are themselves
 * dictionary commands are left out; a variant reachable from several commands belongs to the
 * more common one. A typo in the payload is therefore a (dictionary command, slip) pair: its text
 * is always one of these generated strings and never anything else the user typed.
 */
export const TYPO_VOCABULARY: ReadonlyMap<string, number> = (() => {
  const vocab = new Map<string, number>()
  const add = (variant: string, id: number) => {
    if (variant.length < 2 || variant.length > 24) return
    if (commandId(variant) !== undefined || vocab.has(variant)) return
    vocab.set(variant, id)
  }
  for (const { id, name } of COMMON_COMMANDS) {
    if (name.length < 2) continue
    for (let i = 0; i + 1 < name.length; i++) {
      if (name[i] !== name[i + 1])
        add(name.slice(0, i) + name[i + 1] + name[i] + name.slice(i + 2), id)
    }
    for (let i = 0; i < name.length; i++) {
      add(name.slice(0, i) + name.slice(i + 1), id)
      add(name.slice(0, i + 1) + name.slice(i), id)
    }
  }
  return vocab
})()

/**
 * The command a typo was meant to be (commands.json id), or undefined. A typo is a name in
 * TYPO_VOCABULARY that is not a known executable or alias on this machine.
 */
export function intendedCommand(typed: string, known: ReadonlySet<string>): number | undefined {
  if (known.has(typed) || COMMON_ALIASES.has(typed)) return undefined
  return TYPO_VOCABULARY.get(typed)
}
