// The web AI's year from memory (ChatGPT, Claude.ai and the like, asked to look back on the
// person from what it remembers). The AI answers with one JSON object; the person pastes it
// back. Everything in it is untrusted free text written by a model about the person: it is
// parsed leniently (a stray code fence, smart quotes or a trailing comma must not lose the
// whole answer), each field is checked on its own, cut to its budget, and a field that looks
// like it carries a credential is dropped. Nothing here leaves the browser.

import type { PersonaCode } from './types'

/** Marker the prompt asks for, so a pasted answer can be told apart from other JSON. */
export const MEMORY_MARKER = 'unwrapped-memory-1'

/** How much the AI says it remembers. */
export type MemoryRecall = 'rich' | 'some' | 'thin'

/** When the person usually comes to it. */
export const PEAK_SLOTS = ['dawn', 'morning', 'noon', 'afternoon', 'evening', 'late-night'] as const
export type PeakSlot = (typeof PEAK_SLOTS)[number]

export interface MemoryReport {
  /** Name shown as the narrator ("ChatGPT", "Claude"): the person's pick, else what the AI says. */
  aiName: string
  recall: MemoryRecall | null
  /** "它眼中的你": a nickname it gives the person and one line. */
  portrait: { title: string; line: string } | null
  /** What the person most often came for, at most three. */
  topics: string[]
  peak: { slot: PeakSlot; comment: string } | null
  /** The silliest question it remembers, and what it thinks of it. */
  dumbest: { question: string; comment: string } | null
  /** The harshest the person has been to it. */
  harshest: { quote: string; context: string; comment: string } | null
  catchphrase: { phrase: string; comment: string } | null
  /** If the AIs had a group chat about the person. */
  groupChat: { name: string; messages: { from: string; text: string }[] } | null
  /** Its guess at the four-letter agent persona, with one reason. */
  persona: { code: PersonaCode; why: string } | null
  /** One to three lines it wants to say to the person (card C). */
  verdicts: string[]
  /** A question it thinks the person has not asked yet: the bridge to act 3. */
  unasked: string | null
}

/** Grapheme budgets per field. Longer text is cut with an ellipsis rather than refused. */
export const MEMORY_LIMITS = {
  aiName: 16,
  title: 12,
  line: 60,
  topic: 16,
  comment: 60,
  question: 60,
  quote: 60,
  context: 40,
  phrase: 20,
  chatName: 16,
  chatFrom: 16,
  chatText: 60,
  why: 60,
  verdict: 40,
  unasked: 60,
  /** Group chat lines kept. */
  chatLines: 8,
} as const

export type MemoryParseError =
  /** No JSON object in the text. */
  | 'not-found'
  /** An object was there but could not be read, even after repairs. */
  | 'not-json'
  /** It read, but nothing usable came out of it (the AI remembered nothing, or all was dropped). */
  | 'empty'

export type MemoryParseResult =
  { ok: true; report: MemoryReport; dropped: number } | { ok: false; error: MemoryParseError }

export interface MemoryParseOptions {
  /** Narrator name when the person picked one; else the AI's own `ai` field, else `fallbackName`. */
  aiName?: string | null
  fallbackName: string
  /** True for text that looks like a credential; such a field is dropped. */
  isSecret?: (text: string) => boolean
  /**
   * The prompt's own placeholder texts: a value equal to one is "not filled in", so an AI that
   * echoes the template back does not turn into a fake year.
   */
  placeholders?: readonly string[]
}

/** Pasted text is at most this long; past it, it is not an answer to our prompt. */
export const MEMORY_MAX_CHARS = 20_000

const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g
// Made on first use (constructing one loads ICU break data).
let segmenter: Intl.Segmenter | null = null

function graphemes(text: string): string[] {
  segmenter ??= new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
  return Array.from(segmenter.segment(text), (s) => s.segment)
}

/** Collapse whitespace and cut to `max` graphemes, ending in an ellipsis when cut. */
export function clip(text: string, max: number): string {
  const flat = text.replace(ZERO_WIDTH, '').replace(/\s+/g, ' ').trim()
  const g = graphemes(flat)
  return g.length <= max
    ? flat
    : `${g
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`
}

/** The JSON object in the pasted text: from the first `{` to its matching `}`. */
export function extractObject(text: string): string | null {
  const start = text.indexOf('{')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  // Unbalanced (the answer was cut off): the last `}` is the best guess.
  const end = text.lastIndexOf('}')
  return end > start ? text.slice(start, end + 1) : null
}

/** Repairs for the ways chat UIs and models bend JSON. */
function repair(json: string): string {
  return (
    json
      // Curly double quotes used as JSON quotes (chat apps "smarten" them).
      .replace(/[“”„‟″＂]/g, '"')
      // Trailing commas before a closing bracket.
      .replace(/,\s*([}\]])/g, '$1')
      // Line comments a model sometimes adds after a value.
      .replace(/^\s*\/\/.*$/gm, '')
  )
}

function parseLoose(json: string): unknown {
  try {
    return JSON.parse(json) as unknown
  } catch {
    try {
      return JSON.parse(repair(json)) as unknown
    } catch {
      return undefined
    }
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** A usable string: non-empty after trimming, not a placeholder such as "null" or "不記得". */
function str(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(ZERO_WIDTH, '').trim()
  if (t === '' || /^(?:null|none|n\/a|unknown|-+)$/i.test(t)) return null
  return t
}

const PERSONA = /^[HL][DA][MF][IJ]$/

/** Every string in a JSON value (the template's placeholders). */
export function stringLeaves(value: unknown): string[] {
  if (typeof value === 'string') return [value.trim()]
  if (Array.isArray(value)) return value.flatMap(stringLeaves)
  if (isRecord(value)) return Object.values(value).flatMap(stringLeaves)
  return []
}

/**
 * Read what the web AI wrote. Lenient on form, strict on content: every field is optional and
 * checked on its own, so one bad field costs only itself (`dropped` counts them).
 */
export function parseMemoryReport(raw: string, opts: MemoryParseOptions): MemoryParseResult {
  const text = raw.slice(0, MEMORY_MAX_CHARS).replace(ZERO_WIDTH, '')
  const json = extractObject(text)
  if (json === null) return { ok: false, error: 'not-found' }
  const data = parseLoose(json)
  if (!isRecord(data)) return { ok: false, error: 'not-json' }

  let dropped = 0
  const secret = opts.isSecret ?? (() => false)
  const placeholders = new Set(opts.placeholders ?? [])
  /** A clipped string, or null; a secret-looking value counts as dropped. */
  const field = (v: unknown, max: number): string | null => {
    const s = str(v)
    if (s === null || placeholders.has(s)) return null
    if (secret(s)) {
      dropped++
      return null
    }
    return clip(s, max)
  }
  /** An object whose listed string fields must all be present, else null (and dropped). */
  const group = <K extends string>(
    v: unknown,
    spec: Record<K, number>,
  ): Record<K, string> | null => {
    if (!isRecord(v)) return null
    const out = {} as Record<K, string>
    for (const [k, max] of Object.entries(spec) as [K, number][]) {
      const s = field(v[k], max)
      if (s === null) {
        dropped++
        return null
      }
      out[k] = s
    }
    return out
  }

  const L = MEMORY_LIMITS
  const ownName = field(data.ai, L.aiName)
  const recall = (['rich', 'some', 'thin'] as const).find((r) => r === data.recall) ?? null

  const peakRaw = isRecord(data.peak) ? data.peak : null
  const slot = PEAK_SLOTS.find((s) => s === peakRaw?.slot)
  const peakComment = peakRaw ? field(peakRaw.comment, L.comment) : null
  const peak = slot && peakComment ? { slot, comment: peakComment } : null
  if (peakRaw && !peak) dropped++

  const topics = (Array.isArray(data.topics) ? data.topics : [])
    .map((t) => field(t, L.topic))
    .filter((t): t is string => t !== null)
    .slice(0, 3)

  let groupChat: MemoryReport['groupChat'] = null
  if (isRecord(data.groupChat)) {
    const name = field(data.groupChat.name, L.chatName)
    const messages = (Array.isArray(data.groupChat.messages) ? data.groupChat.messages : [])
      .map((m) => group(m, { from: L.chatFrom, text: L.chatText }))
      .filter((m): m is { from: string; text: string } => m !== null)
      .slice(0, L.chatLines)
    if (name && messages.length >= 2) groupChat = { name, messages }
    else dropped++
  }

  let persona: MemoryReport['persona'] = null
  if (isRecord(data.persona)) {
    const code = typeof data.persona.code === 'string' ? data.persona.code.trim().toUpperCase() : ''
    const why = field(data.persona.why, L.why)
    if (PERSONA.test(code) && why) persona = { code: code as PersonaCode, why }
    else dropped++
  }

  const verdicts = (Array.isArray(data.verdicts) ? data.verdicts : [])
    .map((v) => field(v, L.verdict))
    .filter((v): v is string => v !== null)
    .slice(0, 3)

  const report: MemoryReport = {
    aiName: clip(opts.aiName ?? ownName ?? opts.fallbackName, L.aiName),
    recall,
    portrait: group(data.portrait, { title: L.title, line: L.line }),
    topics,
    peak,
    dumbest: group(data.dumbest, { question: L.question, comment: L.comment }),
    harshest: group(data.harshest, { quote: L.quote, context: L.context, comment: L.comment }),
    catchphrase: group(data.catchphrase, { phrase: L.phrase, comment: L.comment }),
    groupChat,
    persona,
    verdicts,
    unasked: field(data.unasked, L.unasked),
  }
  if (memoryStoryCount(report) === 0 && report.verdicts.length === 0) {
    return { ok: false, error: 'empty' }
  }
  return { ok: true, report, dropped }
}

/** How many memory stories this report can fill. */
export function memoryStoryCount(r: MemoryReport): number {
  return [
    r.portrait,
    r.topics.length > 0 ? r.topics : null,
    r.peak,
    r.dumbest,
    r.harshest,
    r.catchphrase,
    r.groupChat,
    r.persona,
    r.unasked,
  ].filter((x) => x !== null).length
}
