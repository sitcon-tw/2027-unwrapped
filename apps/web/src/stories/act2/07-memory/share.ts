import { memoryCopy } from '@unwrapped/content/copy/memory'
import type { CardSpec, MemoryStoryId, ViewModel } from '@unwrapped/model'

import { fill, storyFrame, type StoryFrameContent } from '@/stories/common'

import { AXIS_ENDS } from '../05-persona/model'
import {
  afterLabel,
  aiSays,
  memoryValue,
  personaLine,
  personaName,
  RECALL_LABEL,
  SLOT_LABEL,
  withAi,
} from './model'
import { memoryScene } from './scene'

// What each memory story shows, as text: the share frame (kicker, hero, up to four one-line
// supports, clue) and the glyphs to load before the page plays. All of it is the AI's untrusted
// text, cleaned by memoryValue; the frame renderer draws it as text only.

const quote = (text: string) => fill(memoryCopy.momentsQuote.text, { text })
const present = (...lines: (string | null | undefined | false)[]) =>
  lines.filter((l): l is string => typeof l === 'string' && l.length > 0)

/**
 * The frame for one story. The blind spot's held-back line is in it only once it was opened
 * (`secretOpen`): until then it is not on screen, so it is not shared either.
 */
export function frameContent(
  vm: ViewModel,
  id: MemoryStoryId,
  secretOpen = false,
): StoryFrameContent | null {
  switch (id) {
    case 'memory-portrait': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.portraitKicker.text, v.aiName),
            hero: v.title,
            support: present(v.line, v.tags.join(' · ')),
            clue: v.recall ? RECALL_LABEL[v.recall] : null,
          }
        : null
    }
    case 'memory-topics': {
      const v = memoryValue(vm, id)
      if (!v) return null
      const [first, ...rest] = v.topics
      const share = (s: number | null) =>
        s === null ? null : fill(memoryCopy.topicsShare.text, { share: s })
      return {
        kicker: withAi(memoryCopy.topicsKicker.text, v.aiName),
        hero: first?.name ?? '',
        heroUnit: share(first?.share ?? null),
        support: present(
          first?.detail,
          ...rest.map((t, i) => present(`${i + 2}. ${t.name}`, share(t.share)).join(' ')),
        ),
      }
    }
    case 'memory-ritual': {
      const v = memoryValue(vm, id)
      if (!v) return null
      const phrase = v.catchphrase ? fill(memoryCopy.ritualQuote.text, { phrase: v.catchphrase }) : null
      const note = v.catchphraseNote ? aiSays(v.aiName, v.catchphraseNote) : null
      return v.slot
        ? {
            kicker: withAi(memoryCopy.ritualKicker.text, v.aiName),
            hero: SLOT_LABEL[v.slot],
            heroUnit: v.hourHint,
            support: present(v.scene, phrase, note),
          }
        : {
            kicker: withAi(memoryCopy.ritualCatchphraseOnlyKicker.text, v.aiName),
            hero: phrase ?? '',
            support: present(note),
          }
    }
    case 'memory-moments': {
      const v = memoryValue(vm, id)
      if (!v) return null
      const d = v.dumbest
      const h = v.harshest
      return {
        kicker: withAi(memoryCopy.momentsKicker.text, v.aiName),
        hero: d ? quote(d.question) : h ? quote(h.quote) : '',
        support: d
          ? present(
              aiSays(v.aiName, d.comment),
              h && `${memoryCopy.momentsHarshestTag.text} ${quote(h.quote)}`,
              h && aiSays(v.aiName, h.comment),
            )
          : present(h?.context, h && aiSays(v.aiName, h.comment)),
      }
    }
    case 'memory-blindspot': {
      const v = memoryValue(vm, id)
      if (!v) return null
      const surface = memoryCopy.blindspotSurfaceLabel.text
      const under = memoryCopy.blindspotUnderneathLabel.text
      return {
        kicker: withAi(memoryCopy.blindspotKicker.text, v.aiName),
        hero: afterLabel(under, v.underneath),
        support: present(
          `${surface} ${afterLabel(surface, v.surface)}`,
          v.analysis,
          secretOpen && v.secretLine,
        ),
      }
    }
    case 'memory-arc': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.arcKicker.text, v.aiName),
            hero: v.after,
            support: present(
              `${memoryCopy.arcEarlyLabel.text} ${v.before}`,
              v.turningPoint,
              v.applause && `${memoryCopy.arcApplauseLabel.text} ${v.applause}`,
            ),
          }
        : null
    }
    case 'memory-group-chat': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.chatKicker.text, v.aiName),
            hero: v.name,
            support: v.messages.slice(0, 4).map((m) => fill(memoryCopy.chatLine.text, m)),
          }
        : null
    }
    case 'memory-persona': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.personaKicker.text, v.aiName),
            hero: v.code,
            heroUnit: personaName(v.code),
            support: present(personaLine(v.code), aiSays(v.aiName, v.why)),
          }
        : null
    }
    case 'memory-unasked': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(
              v.letter ? memoryCopy.closingKicker.text : memoryCopy.closingUnaskedOnlyKicker.text,
              v.aiName,
            ),
            hero: fill(memoryCopy.closingQuote.text, { question: v.unasked }),
            support: present(v.letter, memoryCopy.closingBridge.text),
          }
        : null
    }
  }
}

export function memoryShareFrame(vm: ViewModel, id: MemoryStoryId, secretOpen = false): CardSpec<'story'> {
  return storyFrame(
    id,
    2,
    memoryScene(vm, id),
    frameContent(vm, id, secretOpen) ?? { kicker: null, hero: '' },
  )
}

/** Page 5's frame once its held-back line has been opened. */
export const memoryBlindspotShareFrame = (vm: ViewModel, secretOpen: boolean) =>
  memoryShareFrame(vm, 'memory-blindspot', secretOpen)

/** Every string in a value (the AI's text), for font loading. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings)
  return []
}

/** Copy the pages draw besides the AI's own text. */
const PAGE_COPY: Record<MemoryStoryId, readonly string[]> = {
  'memory-portrait': [
    memoryCopy.portraitLead.text,
    memoryCopy.recallRich.text,
    memoryCopy.recallSome.text,
    memoryCopy.recallThin.text,
  ],
  'memory-topics': [],
  'memory-ritual': [memoryCopy.aiSays.text],
  'memory-moments': [
    memoryCopy.momentsDumbestTag.text,
    memoryCopy.momentsHarshestTag.text,
    memoryCopy.momentsQuote.text,
    memoryCopy.aiSays.text,
  ],
  'memory-blindspot': [
    memoryCopy.blindspotSurfaceLabel.text,
    memoryCopy.blindspotUnderneathLabel.text,
    memoryCopy.blindspotRevealBtn.text,
  ],
  'memory-arc': [
    memoryCopy.arcEarlyLabel.text,
    memoryCopy.arcLateLabel.text,
    memoryCopy.arcApplauseLabel.text,
  ],
  'memory-group-chat': [memoryCopy.chatMembers.text],
  'memory-persona': [
    memoryCopy.personaGuess.text,
    ...Object.values(AXIS_ENDS).flatMap((e) => [e.low, e.high]),
  ],
  'memory-unasked': [memoryCopy.closingUnaskedLabel.text, memoryCopy.closingQuote.text],
}

/** Everything a memory page draws: its frame, all of the AI's text for it, the page's copy. */
export function memoryPageText(vm: ViewModel, id: MemoryStoryId): string[] {
  const c = frameContent(vm, id, true)
  return [
    ...(c ? [c.kicker, c.hero, c.heroUnit, c.clue, ...(c.support ?? [])] : []),
    ...strings(memoryValue(vm, id)),
    ...PAGE_COPY[id],
  ].filter((t): t is string => typeof t === 'string' && t.length > 0)
}
