import { memoryCopy } from '@unwrapped/content/copy/memory'
import {
  MEMORY_LIMITS,
  type MemoryRecall,
  type MemoryStoryId,
  type PeakSlot,
  type ViewModel,
} from '@unwrapped/model'

import { personaLine, personaName } from '@/cards/templates/labels'
import { fill } from '@/stories/common'

import { graphemeCount, safeText } from '@/stories/common/untrusted-text'
import { spoken } from '../common'

// The memory stories (act 2, web AI): what ChatGPT, Claude.ai or another web AI wrote about the
// person from its memory. Every string from the report is untrusted text written by a model: the
// model package already cut it to its budget; here it is also stripped of control and bidi marks
// (safeText) and only ever rendered as a text node.

/**
 * The memory pages this folder draws: every memory story but its verdict, which is the shared
 * verdict page (06b-verdict) with the web AI as the source.
 */
export type MemoryPageId = Exclude<MemoryStoryId, 'memory-verdict'>

type Ok<K extends MemoryStoryId> = Extract<ViewModel[K], { ok: true }>['value']
export type MemoryValue<K extends MemoryStoryId> = Ok<K>

/** The longest budget in the model (MEMORY_LIMITS); safeText only cleans, it does not cut further. */
const LONG = Math.max(...Object.values(MEMORY_LIMITS))
const NAME = MEMORY_LIMITS.aiName

/** The section's value with every string cleaned, or null when the story does not play. */
export function memoryValue<K extends MemoryStoryId>(vm: ViewModel, id: K): Ok<K> | null {
  const s = vm[id]
  if (!s.ok) return null
  return clean(s.value as Ok<K>)
}

function clean<T>(value: T): T {
  if (typeof value === 'string') return safeText(value, LONG) as T
  if (Array.isArray(value)) return value.map(clean) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        k === 'aiName' ? safeText(String(v), NAME) : clean(v),
      ]),
    ) as T
  }
  return value
}

// ── Time ──────────────────────────────────────────────────────────────────

/** Shared beats: kicker, hero, supporting lines, the clue. */
export const TM = { kicker: 120, hero: 520, support: 1700, clue: 2500 } as const

/** Reading time per grapheme of the AI's text, on top of a page's own choreography. */
export const READ_MS = 70
export const MEMORY_MS = 8000

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi)
/** Graphemes in the strings given (nulls count as nothing). */
export const chars = (...parts: (string | null | undefined)[]) =>
  parts.reduce((n, p) => n + (p ? graphemeCount(p) : 0), 0)
/** A page's length: `lead` ms of choreography, then time to read `n` graphemes, within bounds. */
const readMs = (n: number, lead: number, min: number, max: number) =>
  Math.round(clamp(lead + n * READ_MS, min, max))

/** 1 · portrait: the title lands, the tags drop in, then the line. */
export function portraitTimes(v: Ok<'memory-portrait'>) {
  const tags = TM.hero + 1300
  const line = tags + (v.tags.length > 0 ? 500 + v.tags.length * 180 : 0)
  return {
    lead: TM.hero,
    title: TM.hero + 300,
    tags,
    line,
    total: readMs(chars(v.title, v.line, ...v.tags), line, MEMORY_MS, 14_000),
  }
}

/** 2 · topics: one row after another, each given time to be read before the next. */
export function topicTimes(v: Ok<'memory-topics'>) {
  const rows: number[] = []
  let at = TM.hero
  for (const t of v.topics) {
    rows.push(at)
    at += 1400 + chars(t.name, t.detail) * 45
  }
  return { rows, total: Math.round(clamp(at + 2200, MEMORY_MS, 15_000)) }
}

/** 3 · ritual: the time of day first, then what the person types. */
export function ritualTimes(v: Ok<'memory-ritual'>) {
  const timed = v.slot !== null
  const scene = TM.hero + 900
  const bubble = timed ? clamp(scene + 900 + chars(v.scene) * 45, 3200, 6500) : TM.hero
  const note = bubble + (timed ? 900 : 1200)
  return {
    slot: TM.hero,
    scene,
    bubble,
    note,
    total: readMs(chars(v.catchphrase, v.catchphraseNote), note, MEMORY_MS, 14_000),
  }
}

/** 4 · moments: the second scene waits until the first has been read. */
export function momentTimes(v: Ok<'memory-moments'>) {
  const d = v.dumbest
  const h = v.harshest
  const first = TM.hero
  const second =
    d && h ? Math.round(clamp(first + 1600 + chars(d.question, d.comment) * 50, 4200, 8000)) : first
  const lastText = h ? chars(h.context, h.quote, h.comment) : chars(d?.question, d?.comment)
  return { first, second, total: readMs(lastText, second + 1400, 9000, 17_000) }
}

/** 5 · blind spot: what shows, then what is underneath, then why, then the held-back line. */
export function blindspotTimes(v: Ok<'memory-blindspot'>) {
  const underneath = TM.hero + 1700
  const analysis = underneath + 1500
  const reveal = Math.round(clamp(analysis + 1200 + chars(v.analysis) * 35, 6000, 9000))
  // With a secret, leave time after its button to open it and read it.
  const total = v.secretLine
    ? readMs(chars(v.secretLine), reveal + 5000, 13_000, 17_000)
    : readMs(chars(v.analysis), analysis + 1200, 10_000, 15_000)
  return { surface: TM.hero, underneath, analysis, reveal, total }
}

/** 6 · arc: the line down the year draws, each stop lands as it passes. */
export function arcTimes(v: Ok<'memory-arc'>) {
  const before = TM.hero
  const turn = before + 1300 + chars(v.before) * 30
  const after = turn + (v.turningPoint ? 1300 + chars(v.turningPoint) * 25 : 300)
  const applause = after + 1500 + chars(v.after) * 25
  const end = v.applause ? applause : after
  return {
    before,
    turn,
    after,
    applause,
    total: readMs(chars(v.applause ?? v.after), end + 1500, 10_000, 16_000),
  }
}

/** 7 · group chat: each message appears after the previous one had time to be read. */
export const CHAT_FIRST = 1400
export const CHAT_STEP = 1100
const CHAT_STEP_MAX = 3200
const CHAT_READ_MS = 28
export function chatTimes(messages: readonly { text: string }[]): number[] {
  const out: number[] = []
  let at = CHAT_FIRST
  for (const m of messages) {
    out.push(at)
    at += clamp(CHAT_STEP + chars(m.text) * CHAT_READ_MS, CHAT_STEP, CHAT_STEP_MAX)
  }
  return out
}
export function chatMs(messages: readonly { text: string }[]): number {
  const times = chatTimes(messages)
  const last = messages.at(-1)
  const end = last ? times.at(-1)! + 1200 + chars(last.text) * READ_MS : 0
  return Math.round(clamp(end, MEMORY_MS, 24_000))
}

/** 8 · persona: as 2.5, letters one by one, then the axes. */
export const MEMORY_PERSONA_MS = 10_000
export const MEMORY_PERSONA_AXES_MS = 12_500

/** 9 · closing: the letter first; the question surfaces when it has been read. */
export function closingTimes(v: Ok<'memory-unasked'>) {
  const letter = TM.hero
  const question = v.letter
    ? Math.round(clamp(letter + 1200 + chars(v.letter) * 50, 4000, 9500))
    : TM.hero
  const bridge = question + 1600 + chars(v.unasked) * 20
  return {
    letter,
    question,
    bridge,
    total: readMs(chars(v.unasked), bridge + 1600, MEMORY_MS, 17_000),
  }
}

/** How long each memory story plays, from what the AI wrote for it. */
export function memoryDuration(vm: ViewModel, id: MemoryPageId): number {
  switch (id) {
    case 'memory-portrait': {
      const v = memoryValue(vm, id)
      return v ? portraitTimes(v).total : MEMORY_MS
    }
    case 'memory-topics': {
      const v = memoryValue(vm, id)
      return v ? topicTimes(v).total : MEMORY_MS
    }
    case 'memory-ritual': {
      const v = memoryValue(vm, id)
      return v ? ritualTimes(v).total : MEMORY_MS
    }
    case 'memory-moments': {
      const v = memoryValue(vm, id)
      return v ? momentTimes(v).total : MEMORY_MS
    }
    case 'memory-blindspot': {
      const v = memoryValue(vm, id)
      return v ? blindspotTimes(v).total : MEMORY_MS
    }
    case 'memory-arc': {
      const v = memoryValue(vm, id)
      return v ? arcTimes(v).total : MEMORY_MS
    }
    case 'memory-group-chat':
      return chatMs(memoryValue(vm, id)?.messages ?? [])
    case 'memory-persona':
      return memoryValue(vm, id)?.axes ? MEMORY_PERSONA_AXES_MS : MEMORY_PERSONA_MS
    case 'memory-unasked': {
      const v = memoryValue(vm, id)
      return v ? closingTimes(v).total : MEMORY_MS
    }
  }
}

// ── Labels ────────────────────────────────────────────────────────────────

export const SLOT_LABEL: Record<PeakSlot, string> = {
  dawn: memoryCopy.peakDawn.text,
  morning: memoryCopy.peakMorning.text,
  noon: memoryCopy.peakNoon.text,
  afternoon: memoryCopy.peakAfternoon.text,
  evening: memoryCopy.peakEvening.text,
  'late-night': memoryCopy.peakLateNight.text,
}

export const RECALL_LABEL: Record<MemoryRecall, string> = {
  rich: memoryCopy.recallRich.text,
  some: memoryCopy.recallSome.text,
  thin: memoryCopy.recallThin.text,
}

/** Copy with the AI's name in it. */
export const withAi = (text: string, ai: string, vars: Record<string, string | number> = {}) =>
  fill(text, { ai, ...vars })

/** "{ai}：…", the AI's own aside. */
export const aiSays = (ai: string, comment: string) =>
  withAi(memoryCopy.aiSays.text, ai, { comment })

/** Distinct speakers in the group chat, in order of first message. */
export function chatMembers(messages: readonly { from: string }[]): string[] {
  return [...new Set(messages.map((m) => m.from))]
}

/** `text` without `label` in front, when the AI already began its sentence with it. */
export function afterLabel(label: string, text: string): string {
  return text.startsWith(label) && graphemeCount(text) > graphemeCount(label) + 1
    ? text.slice(label.length).trimStart()
    : text
}

/**
 * Bar lengths for the topics, 0..1 of the track: relative to the heaviest share the AI gave.
 * Without a share a row still steps down from the one above, so the ranking reads.
 */
export function topicFractions(shares: readonly (number | null)[]): number[] {
  const known = shares.filter((s): s is number => s !== null)
  const top = known.length > 0 ? Math.max(...known) : null
  const out: number[] = []
  for (const [i, s] of shares.entries()) {
    const prev = out[i - 1] ?? 1
    out.push(s !== null && top ? Math.max(s / top, 0.06) : i === 0 ? 1 : prev * 0.7)
  }
  return out
}

// ── Announcements (aria-live, one per story) ──────────────────────────────

const quoteOf = (text: string) => fill(memoryCopy.momentsQuote.text, { text })

export function memoryAnnounce(vm: ViewModel, id: MemoryPageId): string {
  switch (id) {
    case 'memory-portrait': {
      const v = memoryValue(vm, id)
      return v
        ? spoken(
            withAi(
              // Without tags, their slot goes with the punctuation after it.
              v.tags.length > 0
                ? memoryCopy.portraitAnnounce.text
                : memoryCopy.portraitAnnounce.text.replace(/\{tags\}\S?/u, ''),
              v.aiName,
              { title: v.title, tags: v.tags.join(' '), line: v.line },
            ),
            v.recall ? RECALL_LABEL[v.recall] : null,
          )
        : ''
    }
    case 'memory-topics': {
      const v = memoryValue(vm, id)
      return v
        ? withAi(memoryCopy.topicsAnnounce.text, v.aiName, {
            topics: v.topics
              .map((t) =>
                spoken(
                  `${t.name}${t.share === null ? '' : ` ${fill(memoryCopy.topicsShare.text, { share: t.share })}`}`,
                  t.detail,
                ),
              )
              .join(' '),
          })
        : ''
    }
    case 'memory-ritual': {
      const v = memoryValue(vm, id)
      if (!v) return ''
      if (!v.slot) {
        return spoken(
          withAi(memoryCopy.ritualCatchphraseOnlyKicker.text, v.aiName),
          v.catchphrase ? fill(memoryCopy.ritualQuote.text, { phrase: v.catchphrase }) : null,
          v.catchphraseNote ? aiSays(v.aiName, v.catchphraseNote) : null,
        )
      }
      if (!v.catchphrase) {
        return spoken(
          withAi(memoryCopy.ritualKicker.text, v.aiName),
          SLOT_LABEL[v.slot],
          v.hourHint,
          v.scene,
        )
      }
      return withAi(memoryCopy.ritualAnnounce.text, v.aiName, {
        slot: spoken(SLOT_LABEL[v.slot], v.hourHint),
        scene: v.scene ?? '',
        phrase: v.catchphrase,
        note: v.catchphraseNote ?? '',
      }).trim()
    }
    case 'memory-moments': {
      const v = memoryValue(vm, id)
      if (!v) return ''
      const summary = spoken(
        v.dumbest ? memoryCopy.momentsDumbestTag.text : null,
        v.dumbest ? quoteOf(v.dumbest.question) : null,
        v.dumbest ? aiSays(v.aiName, v.dumbest.comment) : null,
        v.harshest ? memoryCopy.momentsHarshestTag.text : null,
        v.harshest?.context,
        v.harshest ? quoteOf(v.harshest.quote) : null,
        v.harshest ? aiSays(v.aiName, v.harshest.comment) : null,
      )
      return withAi(memoryCopy.momentsAnnounce.text, v.aiName, { summary })
    }
    case 'memory-blindspot': {
      const v = memoryValue(vm, id)
      return v
        ? withAi(memoryCopy.blindspotAnnounce.text, v.aiName, {
            surface: afterLabel(memoryCopy.blindspotSurfaceLabel.text, v.surface),
            underneath: afterLabel(memoryCopy.blindspotUnderneathLabel.text, v.underneath),
            analysis: v.analysis,
            secret: v.secretLine ?? '',
          }).trim()
        : ''
    }
    case 'memory-arc': {
      const v = memoryValue(vm, id)
      return v
        ? withAi(memoryCopy.arcAnnounce.text, v.aiName, {
            before: v.before,
            after: v.after,
            turningPoint: v.turningPoint ?? '',
            applause: v.applause ? spoken(memoryCopy.arcApplauseLabel.text, v.applause) : '',
          }).trim()
        : ''
    }
    case 'memory-group-chat': {
      const v = memoryValue(vm, id)
      return v
        ? spoken(
            withAi(memoryCopy.chatAnnounce.text, v.aiName, { name: v.name }),
            ...v.messages.map((m) => fill(memoryCopy.chatLine.text, m)),
          )
        : ''
    }
    case 'memory-persona': {
      const v = memoryValue(vm, id)
      return v
        ? withAi(memoryCopy.personaAnnounce.text, v.aiName, {
            code: v.code,
            name: personaName(v.code),
            why: v.why,
          })
        : ''
    }
    case 'memory-unasked': {
      const v = memoryValue(vm, id)
      if (!v) return ''
      return v.letter
        ? withAi(memoryCopy.closingAnnounce.text, v.aiName, {
            letter: v.letter,
            question: v.unasked,
          })
        : spoken(
            withAi(memoryCopy.closingUnaskedOnlyKicker.text, v.aiName),
            fill(memoryCopy.closingQuote.text, { question: v.unasked }),
            memoryCopy.closingBridge.text,
          )
    }
  }
}

export { personaLine, personaName }
