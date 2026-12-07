import { memoryCopy } from '@unwrapped/content/copy/memory'
import type { MemoryStoryId, StoryDefinition, StoryProps, ViewModel } from '@unwrapped/model'
import type { ComponentType } from 'react'

import { fill, preloadStoryText, storyFrame, type StoryFrameContent } from '@/stories/common'

import {
  MemoryCatchphrase,
  MemoryDumbest,
  MemoryGroupChat,
  MemoryHarshest,
  MemoryPeakTime,
  MemoryPersona,
  MemoryPortrait,
  MemoryTopics,
  MemoryUnasked,
} from './memory'
import {
  chatMs,
  clueText,
  MEMORY_MS,
  MEMORY_PERSONA_MS,
  memoryAnnounce,
  memoryValue,
  personaLine,
  personaName,
  SLOT_LABEL,
  withAi,
} from './model'
import { memoryScene } from './scene'

const reply = (ai: string, comment: string) => withAi(memoryCopy.aiSays.text, ai, { comment })

/** What each memory story shows, as text: the share frame, and the fonts to load first. */
function frameContent(vm: ViewModel, id: MemoryStoryId): StoryFrameContent | null {
  switch (id) {
    case 'memory-portrait': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.portraitKicker.text, v.aiName),
            hero: v.title,
            support: [memoryCopy.portraitLead.text, v.line],
            clue: clueText(v.aiName, v.recall === 'thin'),
          }
        : null
    }
    case 'memory-topics': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.topicsKicker.text, v.aiName),
            hero: v.topics[0] ?? '',
            support: v.topics.slice(1),
            clue: clueText(v.aiName),
          }
        : null
    }
    case 'memory-peak-time': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.peakKicker.text, v.aiName),
            hero: SLOT_LABEL[v.slot],
            support: [reply(v.aiName, v.comment)],
            clue: clueText(v.aiName),
          }
        : null
    }
    case 'memory-dumbest': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.dumbestKicker.text, v.aiName),
            hero: fill(memoryCopy.dumbestQuote.text, { question: v.question }),
            support: [reply(v.aiName, v.comment)],
            clue: clueText(v.aiName),
          }
        : null
    }
    case 'memory-harshest': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.harshestKicker.text, v.aiName),
            hero: fill(memoryCopy.harshestQuote.text, { quote: v.quote }),
            support: [v.context, reply(v.aiName, v.comment)],
            clue: clueText(v.aiName),
          }
        : null
    }
    case 'memory-catchphrase': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.catchphraseKicker.text, v.aiName),
            hero: fill(memoryCopy.catchphraseQuote.text, { phrase: v.phrase }),
            support: [reply(v.aiName, v.comment)],
            clue: clueText(v.aiName),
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
            clue: clueText(v.aiName),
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
            support: [personaLine(v.code), reply(v.aiName, v.why)],
            clue: clueText(v.aiName),
          }
        : null
    }
    case 'memory-unasked': {
      const v = memoryValue(vm, id)
      return v
        ? {
            kicker: withAi(memoryCopy.unaskedKicker.text, v.aiName),
            hero: fill(memoryCopy.unaskedQuote.text, { question: v.question }),
            support: [memoryCopy.unaskedBridge.text],
            clue: clueText(v.aiName),
          }
        : null
    }
  }
}

function memoryStory(
  id: MemoryStoryId,
  Component: ComponentType<StoryProps>,
  duration: number | ((vm: ViewModel) => number) = MEMORY_MS,
): StoryDefinition {
  return {
    id,
    act: 2,
    duration,
    available: (vm) => memoryValue(vm, id) !== null,
    scene: (vm) => memoryScene(vm, id),
    prepare: (vm) => {
      const c = frameContent(vm, id)
      return preloadStoryText(c ? [c.kicker, c.hero, c.heroUnit, c.clue, ...(c.support ?? [])] : [])
    },
    Component,
    shareFrame: (vm) =>
      storyFrame(id, 2, memoryScene(vm, id), frameContent(vm, id) ?? { kicker: null, hero: '' }),
    announce: (vm) => memoryAnnounce(vm, id),
  }
}

/**
 * Act 2 from a web AI's memory (ChatGPT, Claude.ai…): after the agent stories, or on its own
 * when the person brought only that. No statistics: each page is one thing it remembered.
 */
export const memoryStories: readonly StoryDefinition[] = [
  memoryStory('memory-portrait', MemoryPortrait),
  memoryStory('memory-topics', MemoryTopics),
  memoryStory('memory-peak-time', MemoryPeakTime),
  memoryStory('memory-dumbest', MemoryDumbest),
  memoryStory('memory-harshest', MemoryHarshest),
  memoryStory('memory-catchphrase', MemoryCatchphrase),
  memoryStory('memory-group-chat', MemoryGroupChat, (vm) =>
    chatMs(memoryValue(vm, 'memory-group-chat')?.messages.length ?? 0),
  ),
  memoryStory('memory-persona', MemoryPersona, MEMORY_PERSONA_MS),
  memoryStory('memory-unasked', MemoryUnasked),
]
