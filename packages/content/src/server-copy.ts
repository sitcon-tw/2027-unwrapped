import { act2Copy } from '../copy/act2'
import { act3Copy } from '../copy/act3'
import { cardsCopy } from '../copy/cards'

/**
 * The copy the backend draws on server-rendered cards (README SVG, OG PNG, /s/{id}).
 * crates/api embeds data/server-copy.json, so the Rust side never parses TypeScript.
 * Regenerate with `pnpm --filter @unwrapped/content export:server-copy`; a test fails when the
 * committed JSON is stale.
 */
const CARD_KEYS = [
  'brand',
  'readmeEvent',
  'footerDateFull',
  'footerVenue',
  'url',
  'hashtag',
  'quizEdition',
  'aKicker',
  'cFrom',
  'cOwnQuestion',
  'cInvite',
] as const satisfies readonly (keyof typeof cardsCopy)[]

const PERSONA_CODES = ['H', 'L'].flatMap((a) =>
  ['D', 'A'].flatMap((b) => ['M', 'F'].flatMap((c) => ['I', 'J'].map((d) => `${a}${b}${c}${d}`))),
)

export interface ServerCopy {
  readonly $comment: string
  readonly version: 1
  readonly cards: Readonly<Record<(typeof CARD_KEYS)[number], string>>
  readonly verdictQuote: string
  readonly personas: Readonly<Record<string, { readonly name: string; readonly line: string }>>
}

export function buildServerCopy(): ServerCopy {
  const act2 = act2Copy as Readonly<Record<string, { readonly text: string }>>
  const personas: Record<string, { name: string; line: string }> = {}
  for (const code of PERSONA_CODES) {
    const name = act2[`type${code}Name`]
    const line = act2[`type${code}Line`]
    if (!name || !line) throw new Error(`act2 has no copy for ${code}`)
    personas[code] = { name: name.text, line: line.text }
  }
  return {
    $comment:
      'Generated from copy/cards.ts, act2.ts and act3.ts by src/server-copy.ts. Do not edit; run `pnpm --filter @unwrapped/content export:server-copy`.',
    version: 1,
    cards: Object.fromEntries(CARD_KEYS.map((k) => [k, cardsCopy[k].text])) as ServerCopy['cards'],
    verdictQuote: act3Copy.verdictQuote.text,
    personas,
  }
}

export function serializeServerCopy(copy: ServerCopy = buildServerCopy()): string {
  return `${JSON.stringify(copy, null, 2)}\n`
}
