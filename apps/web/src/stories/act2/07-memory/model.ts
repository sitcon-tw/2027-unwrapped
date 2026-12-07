import { memoryCopy } from '@unwrapped/content/copy/memory'
import type { MemoryStoryId, PeakSlot, ViewModel } from '@unwrapped/model'

import { personaLine, personaName } from '@/cards/templates/labels'
import { fill } from '@/stories/common'

import { safeText } from '../../act3/common/text'
import { spoken } from '../common'

// The memory stories (act 2, web AI): what ChatGPT, Claude.ai or another web AI wrote about the
// person from its memory. Every string from the report is untrusted text written by a model: the
// model package already cut it to its budget; here it is also stripped of control and bidi marks
// (safeText) and only ever rendered as a text node.

type Ok<K extends MemoryStoryId> = Extract<ViewModel[K], { ok: true }>['value']

/** Budgets as in the model (MEMORY_LIMITS); safeText only cleans, it does not cut further. */
const LONG = 60
const NAME = 16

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

/** Play times (ms). The group chat grows with its messages. */
export const MEMORY_MS = 8000
export const MEMORY_PERSONA_MS = 10_000
export const CHAT_FIRST = 1400
export const CHAT_STEP = 1100
export function chatMs(messages: number): number {
  return Math.min(Math.max(CHAT_FIRST + messages * CHAT_STEP + 2600, MEMORY_MS), 14_000)
}

/** Shared beats: kicker, hero, supporting lines, the clue. */
export const TM = { kicker: 120, hero: 520, support: 1700, clue: 2500 } as const

export const SLOT_LABEL: Record<PeakSlot, string> = {
  dawn: memoryCopy.peakDawn.text,
  morning: memoryCopy.peakMorning.text,
  noon: memoryCopy.peakNoon.text,
  afternoon: memoryCopy.peakAfternoon.text,
  evening: memoryCopy.peakEvening.text,
  'late-night': memoryCopy.peakLateNight.text,
}

/** Copy with the AI's name in it. */
export const withAi = (text: string, ai: string, vars: Record<string, string | number> = {}) =>
  fill(text, { ai, ...vars })

/** The small line under every memory story: memory, not statistics. */
export function clueText(ai: string, thin = false): string {
  const clue = withAi(memoryCopy.clue.text, ai)
  return thin ? `${clue} · ${memoryCopy.recallThin.text}` : clue
}

/** Distinct speakers in the group chat, in order of first message. */
export function chatMembers(messages: readonly { from: string }[]): string[] {
  return [...new Set(messages.map((m) => m.from))]
}

// ── Announcements (aria-live, one per story) ──────────────────────────────

export function memoryAnnounce(vm: ViewModel, id: MemoryStoryId): string {
  switch (id) {
    case 'memory-portrait': {
      const v = memoryValue(vm, id)
      return v
        ? withAi(memoryCopy.portraitAnnounce.text, v.aiName, { title: v.title, line: v.line })
        : ''
    }
    case 'memory-topics': {
      const v = memoryValue(vm, id)
      return v
        ? withAi(memoryCopy.topicsAnnounce.text, v.aiName, { topics: v.topics.join(' ') })
        : ''
    }
    case 'memory-peak-time': {
      const v = memoryValue(vm, id)
      return v
        ? withAi(memoryCopy.peakAnnounce.text, v.aiName, {
            slot: SLOT_LABEL[v.slot],
            comment: v.comment,
          })
        : ''
    }
    case 'memory-dumbest': {
      const v = memoryValue(vm, id)
      return v ? withAi(memoryCopy.dumbestAnnounce.text, v.aiName, v) : ''
    }
    case 'memory-harshest': {
      const v = memoryValue(vm, id)
      return v ? withAi(memoryCopy.harshestAnnounce.text, v.aiName, v) : ''
    }
    case 'memory-catchphrase': {
      const v = memoryValue(vm, id)
      return v ? withAi(memoryCopy.catchphraseAnnounce.text, v.aiName, v) : ''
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
      return v ? withAi(memoryCopy.unaskedAnnounce.text, v.aiName, v) : ''
    }
  }
}

export { personaLine, personaName }
