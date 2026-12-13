// The web AI's year from memory (ChatGPT, Claude.ai and the like, asked to look back on the
// person from what it remembers). The AI answers with one JSON object; the person pastes it
// back. Everything in it is untrusted free text written by a model about the person: it is
// parsed leniently (a stray code fence, smart quotes or a trailing comma must not lose the
// whole answer), each field is checked on its own, cut to its budget, and a field that looks
// like it carries a credential is dropped. Nothing here leaves the browser.

import type { PersonaCode } from './types'

/** Marker the prompt asks for, so a pasted answer can be told apart from other JSON. */
export const MEMORY_MARKER = 'unwrapped-memory-2'
/** The first prompt's marker. Its answers are still read (see `parseMemoryReport`). */
export const MEMORY_MARKER_V1 = 'unwrapped-memory-1'

/** How much the AI says it remembers. */
export type MemoryRecall = 'rich' | 'some' | 'thin'

/** When the person usually comes to it. */
export const PEAK_SLOTS = ['dawn', 'morning', 'noon', 'afternoon', 'evening', 'late-night'] as const
export type PeakSlot = (typeof PEAK_SLOTS)[number]

/** One of the year's threads: what it was, how much of the year it took, what it saw there. */
export interface MemoryTopic {
  name: string
  /** 1–100, the AI's guess at its weight; null when it gave none. */
  share: number | null
  detail: string | null
}

/** One persona axis as the AI guesses it: 0 = the low letter (L, A, M, I), 100 = the high one. */
export interface MemoryAxisScore {
  score: number
  evidence: string | null
}

export const MEMORY_AXES = ['energy', 'detail', 'tone', 'process'] as const
export type MemoryAxisKey = (typeof MEMORY_AXES)[number]

export interface MemoryReport {
  /** Name shown as the narrator ("ChatGPT", "Claude"): the person's pick, else what the AI says. */
  aiName: string
  recall: MemoryRecall | null
  /** "它眼中的你": a title it gives the person, a few lines, and up to four memory tags. */
  portrait: { title: string; line: string; tags: string[] } | null
  /** The year's threads, heaviest first, at most three. */
  topics: MemoryTopic[]
  /** When the person comes, and what they say first. Has a slot with a scene, or a catchphrase. */
  ritual: {
    slot: PeakSlot | null
    hourHint: string | null
    scene: string | null
    catchphrase: string | null
    catchphraseNote: string | null
  } | null
  /** The silliest question, and the harshest the person has been. At least one of the two. */
  moments: {
    dumbest: { question: string; comment: string } | null
    harshest: { quote: string; context: string; comment: string } | null
  } | null
  /** What the person shows, what is underneath, and one line it held back. */
  blindspot: { surface: string; underneath: string; analysis: string; secretLine: string | null } | null
  /** How the person changed from early in the year to late. */
  arc: { before: string; after: string; turningPoint: string | null; applause: string | null } | null
  /** If the AIs had a group chat about the person. */
  groupChat: { name: string; messages: { from: string; text: string }[] } | null
  /** Its guess at the four-letter persona, with one reason and, when it gave them, four axes. */
  persona: {
    code: PersonaCode
    why: string
    axes: Record<MemoryAxisKey, MemoryAxisScore> | null
  } | null
  /** One to three lines it wants to say to the person (card C, story 3.2). */
  verdicts: string[]
  /** A short letter and the question it thinks the person has not asked yet: the bridge to act 3. */
  closing: { letter: string | null; unasked: string } | null
}

/** Grapheme budgets per field. Longer text is cut with an ellipsis rather than refused. */
export const MEMORY_LIMITS = {
  aiName: 16,
  title: 16,
  line: 100,
  tag: 16,
  topicName: 22,
  topicDetail: 80,
  hourHint: 24,
  scene: 85,
  phrase: 28,
  phraseNote: 70,
  question: 80,
  quote: 80,
  comment: 85,
  context: 55,
  surface: 55,
  underneath: 55,
  analysis: 140,
  secretLine: 70,
  before: 65,
  after: 65,
  turningPoint: 85,
  applause: 70,
  chatName: 22,
  chatFrom: 16,
  chatText: 100,
  axisEvidence: 40,
  why: 90,
  /** Same cap as the agent's verdicts: the story page, card and README card show 40. */
  verdict: 40,
  letter: 140,
  unasked: 85,
  /** Portrait tags kept. */
  tags: 4,
  /** Topics kept. */
  topics: 3,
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
export const MEMORY_MAX_CHARS = 40_000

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
  /** Strings of an array, each a field, at most `n`. */
  const list = (v: unknown, max: number, n: number): string[] =>
    (Array.isArray(v) ? v : [])
      .map((t) => field(t, max))
      .filter((t): t is string => t !== null)
      .slice(0, n)

  // ── Page 1: portrait ──
  let portrait: MemoryReport['portrait'] = null
  const portraitText = group(data.portrait, { title: L.title, line: L.line })
  if (portraitText && isRecord(data.portrait)) {
    portrait = { ...portraitText, tags: list(data.portrait.tags, L.tag, L.tags) }
  }

  // ── Page 2: topics (v1: an array of strings) ──
  const topics: MemoryTopic[] = (Array.isArray(data.topics) ? data.topics : [])
    .map((t): MemoryTopic | null => {
      if (!isRecord(t)) {
        const name = field(t, L.topicName)
        return name ? { name, share: null, detail: null } : null
      }
      const name = field(t.name, L.topicName)
      if (!name) {
        dropped++
        return null
      }
      return { name, share: share(t.share), detail: field(t.detail, L.topicDetail) }
    })
    .filter((t): t is MemoryTopic => t !== null)
    .slice(0, L.topics)

  // ── Page 3: ritual (v1: `peak` and `catchphrase`) ──
  let ritualRaw: MemoryReport['ritual'] = null
  if (isRecord(data.ritual)) {
    const r = data.ritual
    ritualRaw = {
      slot: PEAK_SLOTS.find((s) => s === r.slot) ?? null,
      hourHint: field(r.hourHint, L.hourHint),
      scene: field(r.scene, L.scene),
      catchphrase: field(r.catchphrase, L.phrase),
      catchphraseNote: field(r.catchphraseNote, L.phraseNote),
    }
  } else if (isRecord(data.peak) || isRecord(data.catchphrase)) {
    const peak = isRecord(data.peak) ? data.peak : null
    const phrase = isRecord(data.catchphrase) ? data.catchphrase : null
    ritualRaw = {
      slot: PEAK_SLOTS.find((s) => s === peak?.slot) ?? null,
      hourHint: null,
      scene: peak ? field(peak.comment, L.scene) : null,
      catchphrase: phrase ? field(phrase.phrase, L.phrase) : null,
      catchphraseNote: phrase ? field(phrase.comment, L.phraseNote) : null,
    }
  }
  let ritual: MemoryReport['ritual'] = null
  if (ritualRaw) {
    const timed = ritualRaw.slot !== null && ritualRaw.scene !== null
    if (timed || ritualRaw.catchphrase !== null) {
      ritual = {
        ...ritualRaw,
        // A slot without its scene is half a story: the catchphrase carries the page alone.
        slot: timed ? ritualRaw.slot : null,
        hourHint: timed ? ritualRaw.hourHint : null,
        scene: timed ? ritualRaw.scene : null,
        catchphraseNote: ritualRaw.catchphrase ? ritualRaw.catchphraseNote : null,
      }
    } else dropped++
  }

  // ── Page 4: moments (v1: top-level `dumbest` and `harshest`) ──
  const momentsRaw = isRecord(data.moments) ? data.moments : data
  const dumbest = group(momentsRaw.dumbest, { question: L.question, comment: L.comment })
  const harshest = group(momentsRaw.harshest, {
    quote: L.quote,
    context: L.context,
    comment: L.comment,
  })
  const moments = dumbest || harshest ? { dumbest, harshest } : null

  // ── Page 5: blindspot (new in v2) ──
  let blindspot: MemoryReport['blindspot'] = null
  const blind = group(data.blindspot, {
    surface: L.surface,
    underneath: L.underneath,
    analysis: L.analysis,
  })
  if (blind && isRecord(data.blindspot)) {
    blindspot = { ...blind, secretLine: field(data.blindspot.secretLine, L.secretLine) }
  }

  // ── Page 6: arc (new in v2) ──
  let arc: MemoryReport['arc'] = null
  const arcText = group(data.arc, { before: L.before, after: L.after })
  if (arcText && isRecord(data.arc)) {
    arc = {
      ...arcText,
      turningPoint: field(data.arc.turningPoint, L.turningPoint),
      applause: field(data.arc.applause, L.applause),
    }
  }

  // ── Page 7: group chat ──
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

  // ── Page 8: persona ──
  let persona: MemoryReport['persona'] = null
  if (isRecord(data.persona)) {
    const code = typeof data.persona.code === 'string' ? data.persona.code.trim().toUpperCase() : ''
    const why = field(data.persona.why, L.why)
    if (PERSONA.test(code) && why) {
      const axes = readAxes(data.persona.axes, code, (v) => field(v, L.axisEvidence))
      if (axes === 'bad') dropped++
      persona = { code: code as PersonaCode, why, axes: axes === 'bad' ? null : axes }
    } else dropped++
  }

  // ── Page 9: closing (v1: a top-level `unasked`) ──
  let closing: MemoryReport['closing'] = null
  if (isRecord(data.closing)) {
    const unasked = field(data.closing.unasked, L.unasked)
    if (unasked) closing = { letter: field(data.closing.letter, L.letter), unasked }
    else dropped++
  } else {
    const unasked = field(data.unasked, L.unasked)
    if (unasked) closing = { letter: null, unasked }
  }

  const report: MemoryReport = {
    aiName: clip(opts.aiName ?? ownName ?? opts.fallbackName, L.aiName),
    recall,
    portrait,
    topics,
    ritual,
    moments,
    blindspot,
    arc,
    groupChat,
    persona,
    verdicts: list(data.verdicts, L.verdict, 3),
    closing,
  }
  if (memoryStoryCount(report) === 0 && report.verdicts.length === 0) {
    return { ok: false, error: 'empty' }
  }
  return { ok: true, report, dropped }
}

/** A topic's weight: a number (or numeric string) rounded into 1–100, else null. */
function share(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseFloat(v) : Number.NaN
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(100, Math.max(1, Math.round(n)))
}

/** The high letter of each axis, in the code's order (H, D, F, J). */
const HIGH: Record<MemoryAxisKey, string> = { energy: 'H', detail: 'D', tone: 'F', process: 'J' }

/**
 * The four axes, or null when the AI gave none. `'bad'` when it gave some that cannot be shown:
 * one missing or without a number, or a score on the other side of the middle from its letter
 * (the dot would contradict the code above it).
 */
function readAxes(
  v: unknown,
  code: string,
  evidence: (v: unknown) => string | null,
): Record<MemoryAxisKey, MemoryAxisScore> | null | 'bad' {
  if (!isRecord(v)) return null
  const out = {} as Record<MemoryAxisKey, MemoryAxisScore>
  for (const [i, key] of MEMORY_AXES.entries()) {
    const raw = v[key]
    const n = isRecord(raw) ? raw.score : raw
    const num = typeof n === 'number' ? n : typeof n === 'string' ? Number.parseFloat(n) : Number.NaN
    if (!Number.isFinite(num)) return 'bad'
    const score = Math.min(100, Math.max(0, Math.round(num)))
    const high = code[i] === HIGH[key]
    if (high ? score < 50 : score > 50) return 'bad'
    out[key] = { score, evidence: isRecord(raw) ? evidence(raw.evidence) : null }
  }
  return out
}

/** How many memory stories this report can fill. */
export function memoryStoryCount(r: MemoryReport): number {
  return [
    r.portrait,
    r.topics.length > 0 ? r.topics : null,
    r.ritual,
    r.moments,
    r.blindspot,
    r.arc,
    r.groupChat,
    r.persona,
    r.closing,
  ].filter((x) => x !== null).length
}
